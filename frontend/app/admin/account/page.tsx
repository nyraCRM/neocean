"use client";

import { Avatar } from "@astryxdesign/core/Avatar";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Section } from "@astryxdesign/core/Section";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ContentSkeleton } from "@/components/ObjectChrome";
import { Shell } from "@/components/Shell";
import { api, Me } from "@/lib/api";

export default function AccountPage() {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    api<Me>("/v1/auth/me").then(setMe).catch(() => undefined);
  }, []);

  return (
    <Shell title="Account">
      <VStack gap={1}>
        <Heading level={1}>Account</Heading>
        <Text color="secondary" as="p">The signed-in human for this workspace.</Text>
      </VStack>
      {!me ? <ContentSkeleton rows={2} /> : (
        <VStack gap={4}>
          <Section variant="muted" padding={4}>
            <HStack gap={3} vAlign="center">
              <Avatar name={me.userid} size="md" tooltip={false} />
              <VStack gap={1}>
                <HStack gap={2} vAlign="center">
                  <Text weight="semibold">{me.userid}</Text>
                  <Badge variant={me.is_admin ? "info" : "neutral"} label={me.is_admin ? "Admin" : "Member"} />
                </HStack>
                <Text color="secondary" type="supporting">Signed in to Neocean</Text>
              </VStack>
            </HStack>
          </Section>
          <HStack>
            <Button
              label="Sign out"
              variant="secondary"
              isLoading={signingOut}
              onClick={async () => {
                setSigningOut(true);
                await api("/v1/auth/logout", { method: "POST" }).catch(() => undefined);
                router.replace("/signin");
              }}
            />
          </HStack>
        </VStack>
      )}
    </Shell>
  );
}
