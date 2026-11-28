
const http = require("http");
const WebSocket = require("ws");

const PORT = process.env.PORT || 10000;
const TOKEN = process.env.BRIDGE_TOKEN;

if (!TOKEN) {
  console.error("BRIDGE_TOKEN environment variable is missing!");
  process.exit(1);
}

const server = http.createServer((req, res) => {
  if (req.method === "GET" && req.url === "/") {
    res.writeHead(200, { "Content-Type": "text/plain" });
    return res.end("Slime Bridge is online!");
  }

  if (req.method === "POST" && req.url === "/test") {
    if (req.headers.authorization !== `Bearer ${TOKEN}`) {
      res.writeHead(401);
      return res.end("Unauthorized");
    }

    let body = "";

    req.on("data", chunk => {
      body += chunk;

      if (body.length > 10000) {
        req.destroy();
      }
    });

    req.on("end", () => {
      try {
        const event = JSON.parse(body);

        if (!["chat", "gift"].includes(event.type)) {
          res.writeHead(400);
          return res.end("Invalid event type");
        }

        broadcast(event);

        res.writeHead(200, {
          "Content-Type": "application/json"
        });

        res.end(JSON.stringify({ ok: true }));
      } catch {
        res.writeHead(400);
        res.end("Invalid JSON");
      }
    });

    return;
  }

  res.writeHead(404);
  res.end("Not found");
});

const wss = new WebSocket.Server({ noServer: true });

server.on("upgrade", (req, socket, head) => {
  const url = new URL(req.url, "http://localhost");

  if (url.pathname !== "/game" ||
      url.searchParams.get("token") !== TOKEN) {
    socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
    socket.destroy();
    return;
  }

  wss.handleUpgrade(req, socket, head, ws => {
    wss.emit("connection", ws, req);
  });
});

wss.on("connection", ws => {
  console.log("Game connected");

  ws.send(JSON.stringify({
    type: "connected"
  }));
});

function broadcast(event) {
  const data = JSON.stringify(event);

  for (const ws of wss.clients) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(data);
    }
  }
}

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on ${PORT}`);
});
