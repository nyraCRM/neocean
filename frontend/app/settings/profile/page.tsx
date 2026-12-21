"use client";

import { Avatar } from "@astryxdesign/core/Avatar";
import { Badge } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Divider } from "@astryxdesign/core/Divider";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Section } from "@astryxdesign/core/Section";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { ContentSkeleton } from "@/components/ObjectChrome";
import { Shell } from "@/components/Shell";
import { api, Me } from "@/lib/api";

export default function ProfilePage() {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [location, setLocation] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    api<Me>("/v1/auth/me")
      .then((d) => {
        setMe(d);
        setFullName(d.full_name || "");
        setEmail(d.email || "");
        setPhone(d.phone || "");
        setJobTitle(d.job_title || "");
        setLocation(d.location || "");
      })
      .catch(() => setError("Profile could not be loaded."));
  }, []);

  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSaved(false);
    try {
      const updated = await api<Me>("/v1/auth/me", {
        method: "PATCH",
        body: JSON.stringify({
          full_name: fullName,
          email,
          phone,
          job_title: jobTitle,
          location,
        }),
      });
      setMe(updated);
      setSaved(true);
    } catch {
      setError("Could not save profile. Try again.");
    } finally {
      setSaving(false);
    }
  }

  const displayName = fullName.trim() || me?.userid || "Account";

  return (
    <Shell title="Profile">
      <VStack gap={1}>
        <Heading level={1}>Profile</Heading>
        <Text color="secondary" as="p">Your account identity and contact information in this workspace.</Text>
      </VStack>
      {error ? <Banner status="error" title={error} collapsible={false} /> : null}
      {saved ? (
        <Banner
          status="success"
          title="Profile updated."
          collapsible={false}
          isDismissable
          dismissLabel="Dismiss"
          onDismiss={() => setSaved(false)}
        />
      ) : null}
      {!me && !error ? <ContentSkeleton rows={4} /> : null}
      {me ? (
        <VStack gap={5}>
          <Section variant="muted" padding={4}>
            <HStack gap={3} vAlign="center">
              <Avatar name={displayName} size="md" tooltip={false} />
              <VStack gap={1}>
                <HStack gap={2} vAlign="center">
                  <Text weight="semibold">{displayName}</Text>
                  <Badge variant={me.is_admin ? "info" : "neutral"} label={me.is_admin ? "Admin" : "Member"} />
                </HStack>
                <Text color="secondary" type="supporting">User id: {me.userid}</Text>
              </VStack>
            </HStack>
          </Section>

          <VStack as="form" gap={4} onSubmit={saveProfile}>
            <Heading level={2}>Contact information</Heading>
            <TextInput
              label="Full name"
              value={fullName}
              onChange={(v) => { setFullName(v); setSaved(false); }}
              placeholder="Your full name"
            />
            <TextInput
              label="Email"
              type="email"
              value={email}
              onChange={(v) => { setEmail(v); setSaved(false); }}
              placeholder="you@company.com"
            />
            <TextInput
              label="Phone"
              type="tel"
              value={phone}
              onChange={(v) => { setPhone(v); setSaved(false); }}
              placeholder="+1 (555) 000-0000"
            />
            <TextInput
              label="Title / role"
              value={jobTitle}
              onChange={(v) => { setJobTitle(v); setSaved(false); }}
              placeholder="e.g. Founder, Staff Engineer"
            />
            <TextInput
              label="Location"
              value={location}
              onChange={(v) => { setLocation(v); setSaved(false); }}
              placeholder="City, Country or Timezone"
            />
            <HStack gap={2}>
              <Button label="Save profile" variant="primary" type="submit" isLoading={saving} />
            </HStack>
          </VStack>

          <Divider />

          <VStack gap={2}>
            <Heading level={2}>Session</Heading>
            <Text color="secondary" type="supporting">Sign out of Neocean on this browser.</Text>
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
        </VStack>
      ) : null}
    </Shell>
  );
}
