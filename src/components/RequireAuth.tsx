import type { ReactNode } from "react";
import { useAuth, SignInButton } from "@clerk/react";


export default function RequireAuth({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth();

  if (!isLoaded) return <p>Loading...</p>;
  if (!isSignedIn) {
    return (
      <p>
        Please sign in. <SignInButton />
      </p>
    );
  }

  return children;
}