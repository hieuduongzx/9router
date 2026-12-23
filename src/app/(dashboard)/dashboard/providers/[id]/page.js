"use client";

import { useParams } from "next/navigation";
import ProviderDetailClient from "./ProviderDetailClient";

export default function ProviderDetailPage() {
  const { id } = useParams();
  return <ProviderDetailClient key={id} providerId={id} />;
}
