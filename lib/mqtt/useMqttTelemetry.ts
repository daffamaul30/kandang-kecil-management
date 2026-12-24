"use client";

import { useEffect, useState } from "react";
import { connectMqtt, subscribeMqtt } from "./client";
import { MQTT_TOPICS } from "./topics";

export interface DeviceStatus {
  status: "online" | "offline";
  wifiConnected?: boolean;
  ssid?: string;
  rssi?: number;
  firmware?: string;
  uptime?: number;
}

export interface SensorData {
  sensor1?: number;
  sensor2?: number;
  unit?: string;
}

export interface RTCData {
  ready?: boolean;
  date?: string;
  time?: string;
}

export interface MqttAck {
  requestId: string;
  command: "start" | "stop";
  status: "started" | "stopped" | "rejected";
  message?: string;
}

export function useMqttTelemetry() {
  const [connected, setConnected] = useState(false);
  const [device, setDevice] = useState<DeviceStatus | null>(null);
  const [sensors, setSensors] = useState<SensorData | null>(null);
  const [rtc, setRtc] = useState<RTCData | null>(null);
  const [lastSeenAt, setLastSeenAt] = useState<Date | null>(null);
  const [lastAck, setLastAck] = useState<MqttAck | null>(null);

  useEffect(() => {
    const mqttClient = connectMqtt();

    const updateConnection = () => {
      setConnected(mqttClient.connected);
    };

    mqttClient.on("connect", updateConnection);
    mqttClient.on("close", updateConnection);
    mqttClient.on("offline", updateConnection);

    updateConnection();

    const unsubscribe = subscribeMqtt((topic, payload) => {
      if (topic === MQTT_TOPICS.STATUS) {
        if (payload.status === "online" || payload.status === "offline") {
          const status = payload as unknown as DeviceStatus;

          setDevice(status);

          if (status.status === "online") {
            setLastSeenAt(new Date());
          }
        }
      }

      if (topic === MQTT_TOPICS.SENSORS) {
        setSensors(payload as unknown as SensorData);
      }

      if (topic === MQTT_TOPICS.RTC) {
        setRtc(payload as unknown as RTCData);
      }

      if (topic === MQTT_TOPICS.ACK) {
        if (
          typeof payload.requestId === "string" &&
          (payload.command === "start" || payload.command === "stop") &&
          (payload.status === "started" ||
            payload.status === "stopped" ||
            payload.status === "rejected")
        ) {
          setLastAck(payload as unknown as MqttAck);
        }
      }
    });

    return () => {
      unsubscribe();

      mqttClient.removeListener("connect", updateConnection);
      mqttClient.removeListener("close", updateConnection);
      mqttClient.removeListener("offline", updateConnection);
    };
  }, []);

  return {
    connected,
    device,
    sensors,
    rtc,
    lastSeenAt,
    lastAck,
  };
}
