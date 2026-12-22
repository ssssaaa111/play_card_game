// Forward only the game socket upgrade. Never forward Pages cookies or URL parameters.
export function onRequestGet({ request }) {
  const origin = request.headers.get("Origin");
  if (origin !== "https://play-card-game-6lm.pages.dev") {
    return new Response("Forbidden", { status: 403 });
  }
  if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
    return new Response("WebSocket required", { status: 426 });
  }
  return fetch("https://star-duel-rooms.baizunhui.workers.dev/duel", {
    headers: { Upgrade: "websocket", Origin: origin },
    redirect: "manual"
  });
}
