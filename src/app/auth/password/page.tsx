import { Suspense } from "react";
import PasswordFactorContent from "./PasswordFactorContent";

export default function PasswordFactorPage() {
  return (
    <Suspense>
      <PasswordFactorContent />
    </Suspense>
  );
}
