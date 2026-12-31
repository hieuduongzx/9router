import bcrypt from "bcryptjs";
import { randomBytes, randomUUID } from "node:crypto";
import { getAdapter } from "../driver.js";
import { creditEntryId, findCreditLedgerEntry, insertCreditLedgerEntry } from "./creditLedgerRepo.js";
import { usdCostToCents } from "../../../shared/utils/usageCharge.js";

export { usdCostToCents };

export const USER_ROLES = Object.freeze({
  ADMIN: "admin",
  USER: "user",
});

const RECOVERY_ADMIN_IDENTITY = Object.freeze({
  username: "admin",
  email: "admin@localhost",
});

const USERNAME_PATTERN = /^[a-zA-Z0-9._-]{3,32}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_CREDIT_ADJUSTMENT_CENTS = 100_000_000;

function normalizeUsername(value) {
  return String(value || "").trim().toLowerCase();
}

function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

function rowToUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    passwordHash: row.passwordHash,
    role: row.role === USER_ROLES.ADMIN ? USER_ROLES.ADMIN : USER_ROLES.USER,
    isActive: row.isActive === 1 || row.isActive === true,
    mustChangePassword: row.mustChangePassword === 1 || row.mustChangePassword === true,
    creditCents: Number.isSafeInteger(row.creditCents) ? row.creditCents : Number(row.creditCents) || 0,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    mustChangePassword: user.mustChangePassword,
    creditCents: user.creditCents,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export function validateUserProfileInput({ username, email }) {
  const normalizedUsername = normalizeUsername(username);
  const normalizedEmail = normalizeEmail(email);

  if (!USERNAME_PATTERN.test(normalizedUsername)) {
    return { error: "Username must be 3-32 characters and use only letters, numbers, dots, underscores, or hyphens." };
  }
  if (normalizedEmail.length > 254 || !EMAIL_PATTERN.test(normalizedEmail)) {
    return { error: "Enter a valid email address." };
  }

  return { username: normalizedUsername, email: normalizedEmail };
}

export function validateRegistrationInput({ username, email, password }) {
  const validated = validateUserProfileInput({ username, email });
  if (validated.error) return validated;
  const invalid = validateNewPassword(password, { username: validated.username });
  if (invalid) return { error: invalid };

  return { ...validated, password };
}

function claimUnownedApiKeys(db, adminId) {
  if (!adminId) return;
  try {
    db.run("UPDATE apiKeys SET ownerUserId = ? WHERE ownerUserId IS NULL", [adminId]);
  } catch {
    // The ownership column is introduced by schema migration and may not exist during a rolling reload.
  }
}

export async function getPrimaryAdmin() {
  const db = await getAdapter();
  const admin = db.get(
    "SELECT * FROM users WHERE role = ? ORDER BY createdAt ASC LIMIT 1",
    [USER_ROLES.ADMIN]
  );
  claimUnownedApiKeys(db, admin?.id);
  return rowToUser(admin);
}

export async function getUserById(id) {
  if (!id) return null;
  const db = await getAdapter();
  return rowToUser(db.get("SELECT * FROM users WHERE id = ?", [id]));
}

export async function getUserByLogin(login) {
  const normalized = String(login || "").trim().toLowerCase();
  if (!normalized) return null;
  const db = await getAdapter();
  return rowToUser(db.get("SELECT * FROM users WHERE username = ? COLLATE NOCASE OR email = ? COLLATE NOCASE", [normalized, normalized]));
}

export async function createUser({
  username,
  email,
  password,
  role = USER_ROLES.USER,
  initialCreditCents = 0,
}) {
  const validated = validateRegistrationInput({ username, email, password });
  if (validated.error) throw new Error(validated.error);
  if (![USER_ROLES.ADMIN, USER_ROLES.USER].includes(role)) throw new Error("Invalid user role.");
  const signupCredit = Number.isSafeInteger(initialCreditCents) && initialCreditCents > 0
    ? Math.min(initialCreditCents, MAX_CREDIT_ADJUSTMENT_CENTS)
    : 0;

  const db = await getAdapter();
  const passwordHash = await bcrypt.hash(validated.password, 12);
  let user = null;

  db.transaction(() => {
    if (db.get("SELECT id FROM users WHERE username = ? COLLATE NOCASE", [validated.username])) {
      const error = new Error("Username is already registered.");
      error.code = "USERNAME_EXISTS";
      throw error;
    }
    if (db.get("SELECT id FROM users WHERE email = ? COLLATE NOCASE", [validated.email])) {
      const error = new Error("Email is already registered.");
      error.code = "EMAIL_EXISTS";
      throw error;
    }

    const userCount = db.get("SELECT COUNT(*) AS count FROM users")?.count || 0;
    const now = new Date().toISOString();
    const nextRole = userCount === 0 ? USER_ROLES.ADMIN : role;
    // First bootstrap admin starts at 0; subsequent users get configured signup credit.
    const creditCents = nextRole === USER_ROLES.ADMIN && userCount === 0 ? 0 : signupCredit;
    user = {
      id: randomUUID(),
      username: validated.username,
      email: validated.email,
      passwordHash,
      role: nextRole,
      isActive: true,
      mustChangePassword: false,
      creditCents,
      createdAt: now,
      updatedAt: now,
    };
    db.run(
      `INSERT INTO users(id, username, email, passwordHash, role, isActive, mustChangePassword, creditCents, createdAt, updatedAt)
       VALUES(?, ?, ?, ?, ?, 1, 0, ?, ?, ?)`,
      [user.id, user.username, user.email, user.passwordHash, user.role, user.creditCents, user.createdAt, user.updatedAt]
    );
    if (creditCents > 0) {
      insertCreditLedgerEntry(db, {
        userId: user.id,
        amountCents: creditCents,
        balanceAfterCents: creditCents,
        type: "signup_bonus",
        source: "registration",
        note: "Signup credit",
        createdAt: now,
      });
    }
    if (user.role === USER_ROLES.ADMIN) claimUnownedApiKeys(db, user.id);
  });

  return publicUser(user);
}

export async function listUsers() {
  const db = await getAdapter();
  return db.all("SELECT * FROM users ORDER BY createdAt ASC").map((row) => publicUser(rowToUser(row)));
}

export async function updateUserProfile(userId, { username, email }) {
  const validated = validateUserProfileInput({ username, email });
  if (validated.error) throw new Error(validated.error);

  const db = await getAdapter();
  let updated = null;
  db.transaction(() => {
    const target = rowToUser(db.get("SELECT * FROM users WHERE id = ?", [userId]));
    if (!target) return;
    if (db.get("SELECT id FROM users WHERE username = ? COLLATE NOCASE AND id != ?", [validated.username, userId])) {
      const error = new Error("Username is already registered.");
      error.code = "USERNAME_EXISTS";
      throw error;
    }
    if (db.get("SELECT id FROM users WHERE email = ? COLLATE NOCASE AND id != ?", [validated.email, userId])) {
      const error = new Error("Email is already registered.");
      error.code = "EMAIL_EXISTS";
      throw error;
    }
    if (target.username === validated.username && target.email === validated.email) {
      updated = publicUser(target);
      return;
    }

    const updatedAt = new Date().toISOString();
    db.run(
      "UPDATE users SET username = ?, email = ?, updatedAt = ? WHERE id = ?",
      [validated.username, validated.email, updatedAt, userId],
    );
    updated = publicUser(rowToUser(db.get("SELECT * FROM users WHERE id = ?", [userId])));
  });
  return updated;
}

export async function updateUserAccess(userId, { role, isActive }) {
  if (role !== undefined && !Object.values(USER_ROLES).includes(role)) {
    throw new Error("Invalid user role.");
  }
  const db = await getAdapter();
  let updated = null;
  db.transaction(() => {
    const target = rowToUser(db.get("SELECT * FROM users WHERE id = ?", [userId]));
    if (!target) return;
    const nextRole = role === undefined ? target.role : role;
    const nextActive = isActive === undefined ? target.isActive : isActive;
    if (target.role === USER_ROLES.ADMIN && target.isActive && (nextRole !== USER_ROLES.ADMIN || !nextActive)) {
      const remaining = db.get(
        "SELECT COUNT(*) AS count FROM users WHERE role = 'admin' AND isActive = 1 AND id != ?",
        [userId],
      );
      if (!remaining?.count) throw new Error("At least one active administrator is required.");
    }
    const updatedAt = new Date().toISOString();
    db.run(
      "UPDATE users SET role = ?, isActive = ?, updatedAt = ? WHERE id = ?",
      [nextRole, nextActive ? 1 : 0, updatedAt, userId],
    );
    updated = publicUser(rowToUser(db.get("SELECT * FROM users WHERE id = ?", [userId])));
  });
  return updated;
}

/**
 * Adds or deducts credit. With an `idempotencyKey` the change is made once per account
 * and key: a repeat changes nothing, whatever its amount, and returns the current user
 * with `alreadyAppliedCents`, the amount of the first call.
 */
export async function adjustUserCredit(userId, adjustmentCents, {
  actorUserId = null,
  source = "admin",
  note = null,
  type = null,
  meta = null,
  idempotencyKey,
} = {}) {
  const entryId = idempotencyKey === undefined ? undefined : creditEntryId(userId, idempotencyKey);
  if (!Number.isSafeInteger(adjustmentCents) || adjustmentCents === 0) {
    throw new Error("Credit adjustment must be a non-zero whole number of cents.");
  }
  if (Math.abs(adjustmentCents) > MAX_CREDIT_ADJUSTMENT_CENTS) {
    throw new Error("Credit adjustment cannot exceed $1,000,000.00.");
  }

  const db = await getAdapter();
  let updated = null;
  db.transaction(() => {
    const target = rowToUser(db.get("SELECT * FROM users WHERE id = ?", [userId]));
    if (!target) return;
    // Ahead of the balance check: the first call may have used up what a repeat would deduct.
    const earlier = entryId ? findCreditLedgerEntry(db, entryId) : null;
    if (earlier) {
      updated = { ...publicUser(target), alreadyAppliedCents: earlier.amountCents };
      return;
    }
    const nextCreditCents = target.creditCents + adjustmentCents;
    if (nextCreditCents < 0) {
      throw new Error("Credit balance cannot be negative.");
    }

    const updatedAt = new Date().toISOString();
    db.run(
      "UPDATE users SET creditCents = ?, updatedAt = ? WHERE id = ?",
      [nextCreditCents, updatedAt, userId]
    );
    insertCreditLedgerEntry(db, {
      id: entryId,
      userId,
      amountCents: adjustmentCents,
      balanceAfterCents: nextCreditCents,
      type: type || (adjustmentCents > 0 ? "topup" : "deduction"),
      source,
      note,
      actorUserId,
      meta,
      createdAt: updatedAt,
    });
    updated = publicUser(rowToUser(db.get("SELECT * FROM users WHERE id = ?", [userId])));
  });
  return updated;
}

/**
 * Debit account credit for completed usage.
 * Takes up to `costUsd` (never negative). Returns actual debited cents.
 */
export async function debitUserCreditForUsage(userId, costUsd, meta = null) {
  const debitCents = usdCostToCents(costUsd);
  if (!userId || debitCents <= 0) {
    return { ok: true, debitedCents: 0, creditCents: null };
  }

  const db = await getAdapter();
  let result = { ok: false, debitedCents: 0, creditCents: null };
  db.transaction(() => {
    const target = rowToUser(db.get("SELECT * FROM users WHERE id = ?", [userId]));
    if (!target) {
      result = { ok: false, debitedCents: 0, creditCents: null, error: "user_not_found" };
      return;
    }
    const available = Math.max(0, target.creditCents || 0);
    const take = Math.min(available, debitCents);
    if (take <= 0) {
      result = { ok: true, debitedCents: 0, creditCents: available, requestedCents: debitCents };
      return;
    }
    const next = available - take;
    const updatedAt = new Date().toISOString();
    db.run("UPDATE users SET creditCents = ?, updatedAt = ? WHERE id = ?", [next, updatedAt, userId]);
    // Without this the balance dropped with nothing in the wallet to explain it:
    // only top-ups and admin adjustments were ever written to the ledger.
    insertCreditLedgerEntry(db, {
      userId,
      amountCents: -take,
      balanceAfterCents: next,
      type: "usage",
      source: "api_usage",
      note: meta?.model ? `${meta.provider || "api"} · ${meta.model}` : "API usage",
      meta,
      createdAt: updatedAt,
    });
    result = { ok: true, debitedCents: take, creditCents: next, requestedCents: debitCents };
  });
  return result;
}

export async function setUserCreditBalance(userId, creditCents, {
  actorUserId = null,
  source = "admin",
  note = null,
} = {}) {
  if (!Number.isSafeInteger(creditCents) || creditCents < 0) {
    throw new Error("Credit balance must be a non-negative whole number of cents.");
  }
  if (creditCents > MAX_CREDIT_ADJUSTMENT_CENTS) {
    throw new Error("Credit balance cannot exceed $1,000,000.00.");
  }

  const db = await getAdapter();
  let updated = null;
  db.transaction(() => {
    const target = rowToUser(db.get("SELECT * FROM users WHERE id = ?", [userId]));
    if (!target) return;
    const delta = creditCents - (target.creditCents || 0);
    const updatedAt = new Date().toISOString();
    db.run(
      "UPDATE users SET creditCents = ?, updatedAt = ? WHERE id = ?",
      [creditCents, updatedAt, userId]
    );
    if (delta !== 0) {
      insertCreditLedgerEntry(db, {
        userId,
        amountCents: delta,
        balanceAfterCents: creditCents,
        type: "set_balance",
        source,
        note: note || "Balance set by administrator",
        actorUserId,
        createdAt: updatedAt,
      });
    }
    updated = publicUser(rowToUser(db.get("SELECT * FROM users WHERE id = ?", [userId])));
  });
  return updated;
}

export async function deleteUserAccount(userId, actorUserId) {
  if (userId === actorUserId) throw new Error("You cannot delete your own account.");
  const db = await getAdapter();
  let deleted = false;
  db.transaction(() => {
    const target = rowToUser(db.get("SELECT * FROM users WHERE id = ?", [userId]));
    if (!target) return;
    if (target.role === USER_ROLES.ADMIN && target.isActive) {
      const remaining = db.get(
        "SELECT COUNT(*) AS count FROM users WHERE role = 'admin' AND isActive = 1 AND id != ?",
        [userId]
      );
      if (!remaining?.count) throw new Error("At least one active administrator is required.");
    }
    const result = db.run("DELETE FROM users WHERE id = ?", [userId]);
    deleted = (result?.changes ?? 0) > 0;
  });
  return deleted;
}

export async function verifyUserCredentials(login, password) {
  if (typeof password !== "string" || !password) return null;
  const user = await getUserByLogin(login);
  if (!user || !user.isActive) return null;
  return (await bcrypt.compare(password, user.passwordHash)) ? user : null;
}

export async function verifyUserPassword(userId, password) {
  if (typeof password !== "string" || !password) return false;
  const user = await getUserById(userId);
  if (!user || !user.isActive) return false;
  return bcrypt.compare(password, user.passwordHash);
}

// Passwords an online guesser tries first. The 2026-11 admin takeover was a
// two-attempt guess, so these are refused outright for any new password.
const COMMON_PASSWORDS = new Set([
  "123456", "1234567", "12345678", "123456789", "1234567890", "111111", "000000", "123123",
  "password", "password1", "password123", "passw0rd", "admin", "admin1", "admin123", "admin1234",
  "administrator", "root", "root123", "qwerty", "qwerty123", "abc123", "abcd1234", "iloveyou",
  "letmein", "welcome", "welcome1", "changeme", "default", "secret", "9router", "router2k",
]);

export function validateNewPassword(password, { username } = {}) {
  if (typeof password !== "string" || password.length < 8 || password.length > 128) {
    return "Password must be 8-128 characters.";
  }
  const lowered = password.toLowerCase();
  if (COMMON_PASSWORDS.has(lowered)) return "This password is too common. Choose a stronger one.";
  if (username && lowered === String(username).toLowerCase()) return "Password must not match the username.";
  return null;
}

export async function updateUserPassword(userId, password, { mustChangePassword = false } = {}) {
  const current = await getUserById(userId);
  const invalid = validateNewPassword(password, { username: current?.username });
  if (invalid) throw new Error(invalid);
  const db = await getAdapter();
  const passwordHash = await bcrypt.hash(password, 12);
  const updatedAt = new Date().toISOString();
  const result = db.run(
    "UPDATE users SET passwordHash = ?, mustChangePassword = ?, updatedAt = ? WHERE id = ?",
    [passwordHash, mustChangePassword ? 1 : 0, updatedAt, userId]
  );
  return (result?.changes ?? 0) > 0;
}

export async function hasSecureAdminAccount() {
  const db = await getAdapter();
  const row = db.get("SELECT id FROM users WHERE role = 'admin' AND isActive = 1 AND mustChangePassword = 0 LIMIT 1");
  return !!row;
}

export async function resetRecoveryAdminCredentials() {
  const db = await getAdapter();
  const temporaryPassword = randomBytes(18).toString("base64url");
  const passwordHash = await bcrypt.hash(temporaryPassword, 12);
  const now = new Date().toISOString();
  const existing = db.get("SELECT id FROM users WHERE role = 'admin' ORDER BY createdAt ASC LIMIT 1");

  if (existing) {
    db.run(
      "UPDATE users SET passwordHash = ?, role = 'admin', isActive = 1, mustChangePassword = 1, updatedAt = ? WHERE id = ?",
      [passwordHash, now, existing.id]
    );
    return { user: publicUser(await getUserById(existing.id)), temporaryPassword };
  }

  const id = randomUUID();
  db.run(
    `INSERT INTO users(id, username, email, passwordHash, role, isActive, mustChangePassword, createdAt, updatedAt)
     VALUES(?, ?, ?, ?, 'admin', 1, 1, ?, ?)`,
    [id, RECOVERY_ADMIN_IDENTITY.username, RECOVERY_ADMIN_IDENTITY.email, passwordHash, now, now]
  );
  return { user: publicUser(await getUserById(id)), temporaryPassword };
}
