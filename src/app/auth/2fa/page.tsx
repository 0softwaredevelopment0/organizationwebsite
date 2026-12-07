import { Suspense } from "react";
import TwoFactorContent from "./TwoFactorContent";

export default function TwoFactorPage() {
  return (
    <Suspense>
      <TwoFactorContent />
    </Suspense>
  );
}
