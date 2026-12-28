"use client";
import { useFormStatus } from "react-dom";
export default function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button disabled={pending} className="btn-primary">
      {pending ? "Saving…" : label}
    </button>
  );
}
