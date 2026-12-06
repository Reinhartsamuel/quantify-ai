"use client";

import { useState } from "react";
import Link from "next/link";
import { Mail, Check, AlertCircle } from "lucide-react";

export function WaitlistForm() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      setStatus("Please enter your email");
      return;
    }
    setSubmitting(true);
    setStatus(null);
    
    try {
      const response = await fetch("/api/waitlist", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email }),
      });
      
      const data = await response.json();
      
      if (response.ok) {
        setStatus("Thanks! You've been added to the waitlist.");
        setEmail("");
        // Reset form after a delay
        setTimeout(() => setStatus(null), 5000);
      } else {
        setStatus(data.message || "Something went wrong");
      }
    } catch (error) {
      setStatus("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="block text-sm font-medium mb-2">
          Email address
        </label>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          className="shadow-sm rounded-md border border-input bg-background p-2 text-sm placeholder-muted-foreground focus-state:outline-none focus-state:ring-2 focus-state:ring-primary focus-state:ring-input"
          placeholder="you@email.com"
        />
      </div>
      
      <button
        type="submit"
        disabled={submitting}
        className="w-full py-2.5 px-4 rounded-md text-sm font-medium transition-colors focus-state:outline-none focus-state:ring-2 focus-state:ring-ring focus-state:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed bg-primary text-primary-foreground hover:bg-primary/90"
      >
        {submitting ? (
          <span className="inline-block animate-spin h-4 w-4 mr-2"></span>
          Adding...
        ) : (
          "Join waitlist"
        )}
      </button>
      
      {status && (
        <div className="mt-3 text-sm {
          status.includes("Thanks") ? "text-success" : "text-destructive"
        }">
          {status}
        </div>
      )}
    </form>
  );
}