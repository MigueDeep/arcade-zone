import { createClient } from "@/lib/supabase/server";

// Ruta temporal (SPEC 04): se elimina en el último paso.
export async function GET() {
  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.getSession();
    if (error) throw error;
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 500 });
  }
}
