
const brokerHost = process.env.NEXT_PUBLIC_EMQX_HOST;
const brokerUsername = process.env.NEXT_PUBLIC_EMQX_USERNAME;
const brokerPassword = process.env.NEXT_PUBLIC_EMQX_PASSWORD;

if (!brokerHost || !brokerUsername || !brokerPassword) {
  throw new Error("Konfigurasi MQTT website belum lengkap.");
}

export const mqttConfig = {
  url: `wss://${brokerHost}:8084/mqtt`,
  username: brokerUsername,
  password: brokerPassword,
  clientId: "kandang-kecil-web",
  reconnectPeriod: 5000,
  connectTimeout: 10000,
};
