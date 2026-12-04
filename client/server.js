import express from "express";

const app = express();
app.use(express.static("public", { extensions: ["html"] }));
app.use("/vendor", express.static("node_modules/socket.io-client/dist"));

const PORT = Number(process.env.PORT) || 3000;
app.listen(PORT, () => console.log(`http://localhost:${PORT}`));
