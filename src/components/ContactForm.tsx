"use client";

import { useState, FormEvent } from "react";
import Icon from "@/components/Icon";

export default function ContactForm() {
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "success" | "error">("idle");
  const [errorText, setErrorText] = useState("");

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    if (!name.trim() || !message.trim()) return;
    if (message.length > 1000) {
      setErrorText("Message too long (max 1000 characters)");
      return;
    }

    setStatus("sending");
    setErrorText("");

    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), message: message.trim() }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to send");

      setStatus("success");
      setName("");
      setMessage("");
      setTimeout(() => setStatus("idle"), 3000);
    } catch (err) {
      setStatus("error");
      setErrorText(err instanceof Error ? err.message : "Failed to send");
    }
  };

  return (
    <div className="panel p-7 sm:p-8 max-w-lg mx-auto" style={{ borderTop: "3px solid var(--accent)" }}>
      <p className="eyebrow">Contact</p>
      <h3 className="font-display text-xl font-semibold mt-3 mb-1.5">Send a message</h3>
      <p className="text-sm mb-6" style={{ color: "var(--text-secondary)" }}>
        Your message is delivered to the Discord channel.
      </p>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="contact-name" className="label">Name</label>
          <input
            id="contact-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="field"
            placeholder="Your name"
            required
            maxLength={50}
            disabled={status === "sending"}
          />
        </div>
        <div>
          <label htmlFor="contact-message" className="label">Message</label>
          <textarea
            id="contact-message"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="field min-h-[120px] resize-y"
            placeholder="Your message…"
            required
            maxLength={1000}
            disabled={status === "sending"}
          />
          <p className="text-xs mt-1.5 text-right mono" style={{ color: "var(--text-muted)" }}>
            {message.length}/1000
          </p>
        </div>

        {errorText && (
          <p className="text-xs" role="alert" style={{ color: "var(--danger)" }}>
            {errorText}
          </p>
        )}

        <button
          type="submit"
          disabled={status === "sending" || !name.trim() || !message.trim()}
          className="btn btn-primary w-full"
        >
          {status === "sending" && <><Icon name="loader" className="animate-spin text-[15px]" /> Sending…</>}
          {status === "success" && <><Icon name="check" className="text-[15px]" /> Sent</>}
          {status === "idle" && <><Icon name="discord" className="text-[15px]" /> Send</>}
          {status === "error" && <><Icon name="refresh" className="text-[15px]" /> Try again</>}
        </button>
      </form>
    </div>
  );
}
