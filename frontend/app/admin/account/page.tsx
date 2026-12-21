"use client";

import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Shell } from "@/components/Shell";
import { api, Me } from "@/lib/api";

export default function AccountPage() {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    api<Me>("/v1/auth/me").then(setMe).catch(() => undefined);
  }, []);

  return (
    <Shell title="Account">
      <VStack gap={2}>
        <Heading level={1}>Account</Heading>
        <Text color="secondary" as="p">The signed-in human for this workspace.</Text>
      </VStack>
      <VStack gap={3} maxWidth={640}>
        <VStack gap={1}>
          <Text color="secondary">User id</Text>
          <Text>{me?.userid || "—"}</Text>
        </VStack>
        <VStack gap={1}>
          <Text color="secondary">Role</Text>
          <Text>{me?.is_admin ? "Admin" : "Member"}</Text>
        </VStack>
        <Button
          label="Sign out"
          variant="secondary"
          onClick={async () => {
            await api("/v1/auth/logout", { method: "POST" }).catch(() => undefined);
            router.replace("/signin");
          }}
        />
      </VStack>
    </Shell>
  );
}
