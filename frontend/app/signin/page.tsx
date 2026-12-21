"use client";

import Image from "next/image";
import { FormEvent, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api";

export default function SignInPage() {
  const router = useRouter();
  const useridRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const [userid, setUserid] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (!userid.trim()) {
      setError("Enter a user id.");
      useridRef.current?.focus();
      return;
    }
    if (!password) {
      setError("Enter a password.");
      passwordRef.current?.focus();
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
      passwordRef.current?.focus();
    }
  }

  return (
    <>
      <a className="skip" href="#userid">Skip to content</a>
      <main className="signin">
        <form onSubmit={onSubmit}>
          <p className="brand">
            <Image src="/logo.png" alt="" width={28} height={28} />
            Neocean
          </p>
          <h1 className="view-title">Sign in</h1>
          <p className="page-lead">Sign in to this workspace.</p>
          <label className="field-label" htmlFor="userid">User id</label>
          <input
            ref={useridRef}
            id="userid"
            name="userid"
            type="text"
            autoComplete="username"
            autoFocus
            value={userid}
            onChange={(e) => setUserid(e.target.value)}
          />
          <label className="field-label" htmlFor="password">Password</label>
          <input
            ref={passwordRef}
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <button className="btn" type="submit">Sign in</button>
          {error ? <p className="error" role="alert">{error}</p> : null}
        </form>
      </main>
    </>
  );
}
