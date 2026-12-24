import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { pool } from "@/lib/db/pool";
import { reportServerError } from "@/lib/monitoring/server";

// Deletes the account and everything in it, or nothing at all.
export async function DELETE() {
  try {
    const requestHeaders = await headers();
    // A cached login still works for five minutes after it was ended.
    const session = await auth.api.getSession({
      headers: requestHeaders,
      query: { disableCookieCache: true },
    });
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await deleteUser(session.user.id);

    // Clears the cookies. The login itself went with the account.
    await auth.api
      .signOut({ headers: requestHeaders })
      .catch((error) => reportServerError("account/cookies", error));
    return NextResponse.json({ ok: true });
  } catch (error) {
    reportServerError("account/delete", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

async function deleteUser(id: string) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // First, because the database refuses to delete the user's own exercises
    // while a workout or template uses them. Everything else follows the user.
    await client.query("DELETE FROM workout_sessions WHERE user_id = $1", [id]);
    await client.query("DELETE FROM workout_templates WHERE user_id = $1", [id]);
    await client.query('DELETE FROM better_auth."user" WHERE id = $1', [id]);
    await client.query("COMMIT");
  } catch (error) {
    client.release(true); // closing the connection undoes the transaction
    throw error;
  }
  client.release();
}
