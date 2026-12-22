
"use client";

import mqtt, { type MqttClient } from "mqtt";
import { mqttConfig } from "./config";
import { MQTT_TOPICS } from "./topics";

let client: MqttClient | null = null;

type MqttMessageHandler = (
  topic: string,
  payload: Record<string, unknown>
) => void;

const handlers = new Set<MqttMessageHandler>();

export function connectMqtt(): MqttClient {
  if (client) {
    return client;
  }

  client = mqtt.connect(mqttConfig.url, {
    username: mqttConfig.username,
    password: mqttConfig.password,
    clientId: mqttConfig.clientId,
    reconnectPeriod: mqttConfig.reconnectPeriod,
    connectTimeout: mqttConfig.connectTimeout,
    clean: true,
  });

  client.on("connect", () => {
    console.log("[MQTT] Terhubung ke EMQX.");

    client?.subscribe(
      Object.values(MQTT_TOPICS),
      { qos: 0 },
      (error) => {
        if (error) {
          console.error("[MQTT] Gagal subscribe:", error);
        } else {
          console.log("[MQTT] Berhasil subscribe semua topic.");
        }
      }
    );
  });

  client.on("message", (topic, message) => {
    try {
      const payload = JSON.parse(message.toString());

      if (
        typeof payload !== "object" ||
        payload === null ||
        Array.isArray(payload)
      ) {
        return;
      }

      handlers.forEach((handler) => handler(topic, payload));
    } catch {
      console.error("[MQTT] Payload JSON tidak valid:", topic);
    }
  });

  client.on("reconnect", () => {
    console.log("[MQTT] Mencoba menghubungkan kembali...");
  });

  client.on("error", (error) => {
    console.error("[MQTT] Error:", error.message);
  });

  client.on("close", () => {
    console.log("[MQTT] Koneksi ditutup.");
  });

  return client;
}

export function subscribeMqtt(
  handler: MqttMessageHandler
): () => void {
  handlers.add(handler);

  return () => {
    handlers.delete(handler);
  };
}

export function disconnectMqtt(): void {
  if (client) {
    client.end(true);
    client = null;
  }
}
