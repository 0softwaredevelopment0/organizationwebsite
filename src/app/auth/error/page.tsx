"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import AuthLayout from "@/components/AuthLayout";
import Icon from "@/components/Icon";

const errors: Record<string, { title: string; description: string }> = {
  OAuthAccountNotLinked: {
    title: "Account not linked",
    description: "This email is already used with another sign-in method. Please sign in with the same provider.",
  },
  OAuthSignin: {
    title: "Sign-in failed",
    description: "Could not sign in with the selected service. Please try again.",
  },
  OAuthCallback: {
    title: "Callback error",
    description: "Something went wrong during sign-in confirmation. Please try again.",
  },
  AccessDenied: {
    title: "Access denied",
    description: "You don't have permission to access this resource.",
  },
  default: {
    title: "Authentication error",
    description: "An unknown error occurred. Please try signing in again.",
  },
};

function ErrorContent() {
  const searchParams = useSearchParams();
  const error = searchParams.get("error") || "default";
  const info = errors[error] || errors.default;

  return (
    <AuthLayout eyebrow="Authentication error" title={info.title}>
      <div
        className="flex gap-3 text-[13px] leading-relaxed p-4 border-l-2 mb-6"
        style={{ background: "var(--danger-soft)", borderColor: "var(--danger)", color: "var(--danger)" }}
      >
        <Icon name="alert-triangle" className="mt-0.5 shrink-0 text-[16px]" />
        <span style={{ color: "var(--text-secondary)" }}>{info.description}</span>
      </div>
      <Link href="/auth/signin" className="btn btn-primary w-full h-11">
        <Icon name="arrow-left" className="text-[16px]" />
        Try again
      </Link>
    </AuthLayout>
  );
}

export default function AuthErrorPage() {
  return (
    <Suspense>
      <ErrorContent />
    </Suspense>
  );
}
