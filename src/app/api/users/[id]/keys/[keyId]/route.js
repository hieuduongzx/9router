import { NextResponse } from "next/server";
import { getDashboardAccount } from "@/lib/auth/dashboardSession";
import { deleteApiKey, updateApiKey } from "@/lib/db/index.js";

export const dynamic = "force-dynamic";

/**
 * An administrator turns one key of an account on or off. The owner can turn it back on;
 * after a leak, DELETE is what lasts.
 */
export async function PATCH(request, { params }) {
  try {
    const account = await getDashboardAccount(request);
    if (!account || account.role !== "admin") {
      return NextResponse.json({ error: "Administrator access required" }, { status: 403 });
    }

    const { id, keyId } = await params;
    const body = await request.json().catch(() => ({}));
    if (typeof body?.isActive !== "boolean") {
      return NextResponse.json({ error: "isActive must be boolean" }, { status: 400 });
    }
    // Without an owner the update would match a key of any account.
    if (!id) return NextResponse.json({ error: "User not found" }, { status: 404 });
    const key = await updateApiKey(keyId, { isActive: body.isActive }, id);
    if (!key) return NextResponse.json({ error: "Key not found" }, { status: 404 });
    return NextResponse.json({ key: { id: key.id, name: key.name, isActive: key.isActive } });
  } catch (error) {
    return NextResponse.json({ error: error.message || "Unable to update key" }, { status: 400 });
  }
}

/** Deletes one key of the account for good. */
export async function DELETE(request, { params }) {
  try {
    const account = await getDashboardAccount(request);
    if (!account || account.role !== "admin") {
      return NextResponse.json({ error: "Administrator access required" }, { status: 403 });
    }

    const { id, keyId } = await params;
    // Without an owner the delete would match a key of any account.
    if (!id) return NextResponse.json({ error: "User not found" }, { status: 404 });
    if (!(await deleteApiKey(keyId, id))) return NextResponse.json({ error: "Key not found" }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: error.message || "Unable to delete key" }, { status: 400 });
  }
}
