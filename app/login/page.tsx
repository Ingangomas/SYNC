"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleGoogleLogin() {
    setLoading(true);
    setError(null);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    if (error) {
      setError(error.message);
      setLoading(false);
    }
  }

  return (
    <div className="page" style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: "100vh" }}>
      <div className="card" style={{ maxWidth: 380, width: "100%", textAlign: "center" }}>
        {/* TODO: reemplazar por <img src="/logo-angote.png" alt="Angote Constructora" style={{ width: 56, height: 56, borderRadius: 14 }} /> cuando tengamos el archivo del logo */}
        <div className="brand-mark" style={{ width: 56, height: 56, borderRadius: 14, fontSize: 22, margin: "0 auto 20px" }}>S</div>
        <h1 style={{ marginTop: 0, fontSize: 24 }}>Sync</h1>
        <p style={{ color: "var(--text-muted)", marginTop: 6, marginBottom: 28 }}>Inicia sesion con tu cuenta de Google autorizada.</p>
        <button className="btn btn-primary" style={{ width: "100%", justifyContent: "center" }} onClick={handleGoogleLogin} disabled={loading}>
          {loading ? "Redirigiendo..." : "Iniciar sesion con Google"}
        </button>
        {error && <p style={{ color: "var(--estado-retrasado)", fontSize: 13, marginTop: 12 }}>{error}</p>}
      </div>
    </div>
  );
}
