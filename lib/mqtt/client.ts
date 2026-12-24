"use client";

import mqtt, { type MqttClient } from "mqtt";
import { mqttConfig } from "./config";
import { MQTT_TOPICS } from "./topics";

let client: MqttClient | null = null;

type MqttMessageHandler = (
  topic: string,
  payload: Record<string, unknown>,
) => void;

export type MqttCommand = "start" | "stop" | "heartbeat";

const handlers = new Set<MqttMessageHandler>();

export function connectMqtt(): MqttClient {
  if (client) return client;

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

    const topics = [
      MQTT_TOPICS.STATUS,
      MQTT_TOPICS.SENSORS,
      MQTT_TOPICS.RTC,
      MQTT_TOPICS.ACK,
    ];

    client?.subscribe(topics, { qos: 0 }, (error) => {
      if (error) {
        console.error("[MQTT] Gagal subscribe:", error);
      } else {
        console.log("[MQTT] Berhasil subscribe telemetry dan ACK.");
      }
    });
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

export function publishMqttCommand(
  command: MqttCommand,
  requestId?: string,
): boolean {
  if (!client || !client.connected) {
    console.error("[MQTT] Perintah tidak dikirim. Broker belum terhubung.");
    return false;
  }

  if (command !== "heartbeat" && !requestId) {
    console.error("[MQTT] Request ID wajib untuk start dan stop.");
    return false;
  }

  const payload = JSON.stringify({
    command,
    ...(command !== "heartbeat" ? { requestId } : {}),
  });

  client.publish(
    MQTT_TOPICS.COMMAND,
    payload,
    {
      qos: 0,
      retain: false,
    },
    (error) => {
      if (error) {
        console.error("[MQTT] Gagal mengirim perintah:", error);
      } else {
        console.log(`[MQTT] Perintah ${command} dikirim.`);
      }
    },
  );

  return true;
}

export function subscribeMqtt(handler: MqttMessageHandler): () => void {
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
