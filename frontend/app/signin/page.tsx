"use client";

import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import Image from "next/image";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api";

export default function SignInPage() {
  const router = useRouter();
  const [userid, setUserid] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [useridError, setUseridError] = useState("");
  const [passwordError, setPasswordError] = useState("");

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setUseridError("");
    setPasswordError("");
    if (!userid.trim()) {
      setUseridError("Enter a user id.");
      return;
    }
    if (!password) {
      setPasswordError("Enter a password.");
      return;
    }
    try {
      await api("/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ userid: userid.trim(), password }),
      });
      router.replace("/");
    } catch (err) {
      setPassword("");
      setError(err instanceof ApiError ? err.message : "User id or password is incorrect.");
    }
  }

  return (
    <VStack hAlign="center" vAlign="center" minHeight="100dvh" padding={6} gap={4}>
      <Link className="skip" href="#userid">Skip to content</Link>
      <VStack as="form" gap={4} maxWidth={360} width="100%" onSubmit={onSubmit}>
        <HStack gap={2} vAlign="center">
          <Image src="/logo.png" alt="" width={28} height={28} />
          <Text>Neocean</Text>
        </HStack>
        <Heading level={1}>Sign in</Heading>
        <Text color="secondary" as="p">Sign in to this workspace.</Text>
        <TextInput
          label="User id"
          htmlName="userid"
          autoComplete="username"
          hasAutoFocus
          value={userid}
          onChange={setUserid}
          status={useridError ? { type: "error", message: useridError } : undefined}
        />
        <TextInput
          label="Password"
          type="password"
          htmlName="password"
          autoComplete="current-password"
          value={password}
          onChange={setPassword}
          status={passwordError ? { type: "error", message: passwordError } : undefined}
        />
        <Button label="Sign in" variant="primary" type="submit" />
        {error ? <Text as="p">{error}</Text> : null}
      </VStack>
    </VStack>
  );
}
