"use client";

import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { pixel, proportional, Table } from "@astryxdesign/core/Table";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { FormEvent, useEffect, useState } from "react";
import { Shell } from "@/components/Shell";
import { api } from "@/lib/api";

type Member = { id: string; userid: string; is_admin: boolean; created_at: string };
type MemberRow = Member & Record<string, unknown>;

export default function TeamPage() {
  const [members, setMembers] = useState<Member[]>([]);
  const [userid, setUserid] = useState("");
  const [password, setPassword] = useState("");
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

  return (
    <Shell title="Team">
      <VStack gap={2}>
        <Heading level={1}>Team</Heading>
        <Text color="secondary" as="p">The people in this workspace.</Text>
      </VStack>
      {error ? <Text as="p">{error}</Text> : null}
      <Table
        data={members as MemberRow[]}
        idKey="id"
        columns={[
          { key: "userid", header: "Member", width: proportional(1) },
          { key: "is_admin", header: "Role", width: pixel(100), renderCell: (member) => member.is_admin ? "Admin" : "Member" },
          { key: "created_at", header: "Created", width: pixel(180), renderCell: (member) => new Date(member.created_at).toLocaleString() },
          { key: "id", header: "Password", width: pixel(280), renderCell: (member) => <SetPassword memberId={member.id} /> },
        ]}
      />
      <VStack as="form" gap={3} onSubmit={async (e: FormEvent) => {
        e.preventDefault();
        await api("/v1/admin/members", { method: "POST", body: JSON.stringify({ userid, password }) });
        setUserid("");
        setPassword("");
        await reload();
      }}>
        <Heading level={2}>Add member</Heading>
        <TextInput label="User id" value={userid} onChange={setUserid} />
        <TextInput label="Password" type="password" value={password} onChange={setPassword} />
        <Button label="Add member" variant="primary" type="submit" />
      </VStack>
    </Shell>
  );
}

function SetPassword({ memberId }: { memberId: string }) {
  const [password, setPassword] = useState("");
  return (
    <HStack as="form" gap={2} vAlign="end" onSubmit={async (e: FormEvent) => {
      e.preventDefault();
      await api(`/v1/admin/members/${memberId}/password`, { method: "POST", body: JSON.stringify({ password }) });
      setPassword("");
    }}>
      <TextInput label="Set password" type="password" value={password} onChange={setPassword} isLabelHidden />
      <Button label="Set password" variant="secondary" type="submit" />
    </HStack>
  );
}
