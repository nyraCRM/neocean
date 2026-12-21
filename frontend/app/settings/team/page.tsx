"use client";

import { Avatar } from "@astryxdesign/core/Avatar";
import { Badge } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { pixel, proportional, Table } from "@astryxdesign/core/Table";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { FormEvent, useEffect, useState } from "react";
import { PlusIcon } from "@/components/Icons";
import { ContentSkeleton } from "@/components/ObjectChrome";
import { Shell } from "@/components/Shell";
import { api } from "@/lib/api";

type Member = { id: string; userid: string; is_admin: boolean; created_at: string };
type MemberRow = Member & Record<string, unknown>;

export default function TeamSettingsPage() {
  const [members, setMembers] = useState<Member[] | null>(null);
  const [open, setOpen] = useState(false);
  const [userid, setUserid] = useState("");
  const [password, setPassword] = useState("");
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState("");
  const [error, setError] = useState("");

  async function reload() {
    const data = await api<{ members: Member[] }>("/v1/admin/members");
    setMembers(data.members);
  }

  useEffect(() => {
    api<{ members: Member[] }>("/v1/admin/members")
      .then((data) => setMembers(data.members))
      .catch(() => setError("Team is not available."));
  }, []);

  async function addMember(event: FormEvent) {
    event.preventDefault();
    if (!userid.trim() || !password) {
      setAddError("Enter both a user id and a password.");
      return;
    }
    setAdding(true);
    setAddError("");
    try {
      await api("/v1/admin/members", { method: "POST", body: JSON.stringify({ userid: userid.trim(), password }) });
      setUserid("");
      setPassword("");
      setOpen(false);
      await reload();
    } catch {
      setAddError("Could not add member. Try again.");
    } finally {
      setAdding(false);
    }
  }

  return (
    <Shell
      title="Team"
      action={
        <Button
          label="Add member"
          variant="primary"
          icon={<Icon icon={PlusIcon} />}
          onClick={() => { setAddError(""); setOpen(true); }}
        />
      }
    >
      <VStack gap={1}>
        <Heading level={1}>Team</Heading>
        <Text color="secondary" as="p">The people in this workspace.</Text>
      </VStack>
      {error ? <Banner status="error" title={error} collapsible={false} /> : null}
      {!error && members === null ? <ContentSkeleton rows={3} /> : null}
      {!error && members ? (
        <Table
          data={members as MemberRow[]}
          idKey="id"
          columns={[
            {
              key: "userid",
              header: "Member",
              width: proportional(1),
              renderCell: (member) => (
                <HStack gap={2} vAlign="center">
                  <Avatar name={member.userid} size="sm" tooltip={false} />
                  <Text weight="medium">{member.userid}</Text>
                </HStack>
              ),
            },
            {
              key: "is_admin",
              header: "Role",
              width: pixel(110),
              renderCell: (member) => (
                <Badge variant={member.is_admin ? "info" : "neutral"} label={member.is_admin ? "Admin" : "Member"} />
              ),
            },
            {
              key: "created_at",
              header: "Created",
              width: pixel(175),
              renderCell: (member) => <Text type="supporting" color="secondary">{new Date(member.created_at).toLocaleString()}</Text>,
            },
            { key: "id", header: "Reset password", width: pixel(280), renderCell: (member) => <SetPassword memberId={member.id} /> },
          ]}
        />
      ) : null}

      <Dialog isOpen={open} onOpenChange={setOpen} purpose="form">
        <DialogHeader title="Add member" subtitle="Create a human sign-in for this workspace." onOpenChange={setOpen} />
        <VStack as="form" gap={3} padding={4} onSubmit={addMember}>
          {addError ? <Banner status="error" title={addError} collapsible={false} /> : null}
          <TextInput label="User id" value={userid} onChange={setUserid} hasAutoFocus isRequired />
          <TextInput label="Password" type="password" value={password} onChange={setPassword} isRequired />
          <HStack gap={2} hAlign="end">
            <Button label="Cancel" variant="secondary" isDisabled={adding} onClick={() => setOpen(false)} />
            <Button label="Add member" variant="primary" type="submit" isLoading={adding} />
          </HStack>
        </VStack>
      </Dialog>
    </Shell>
  );
}

function SetPassword({ memberId }: { memberId: string }) {
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  return (
    <HStack
      as="form"
      gap={2}
      vAlign="end"
      onSubmit={async (e: FormEvent) => {
        e.preventDefault();
        if (!password) return;
        setSaving(true);
        try {
          await api(`/v1/admin/members/${memberId}/password`, { method: "POST", body: JSON.stringify({ password }) });
          setPassword("");
          setSaved(true);
          window.setTimeout(() => setSaved(false), 1800);
        } finally {
          setSaving(false);
        }
      }}
    >
      <TextInput label="Set password" type="password" placeholder="New password" value={password} onChange={setPassword} isLabelHidden />
      <Button
        label={saved ? "Updated" : "Set password"}
        variant="secondary"
        type="submit"
        isLoading={saving}
        isDisabled={!password}
      />
    </HStack>
  );
}
