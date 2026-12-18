// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

// This Source Code Form is subject to the terms of the Mozilla Public
// License, v2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/

import type { PointCloud2 } from "./ros";

type FixedString = { size: number; data: Uint8Array | number[] };
type Stamp = { sec?: number; nanosec?: number; nsec?: number };
type FixedHeader = { frame_id?: FixedString; stamp?: Stamp };
type Point = {
  x: number;
  y: number;
  z: number;
  intensity: number;
  ring: number;
  return_type: number;
  time: number;
};
type Cloud = {
  header?: FixedHeader;
  height: number;
  width: number;
  is_dense: boolean;
  point_count: number;
  points: Point[];
};

export function fixedString(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }
  const text = value as FixedString | undefined;
  if (
    !text ||
    !Number.isInteger(text.size) ||
    text.size < 0 ||
    !(text.data instanceof Uint8Array || Array.isArray(text.data)) ||
    text.size > text.data.length
  ) {
    return "";
  }
  const bytes =
    text.data instanceof Uint8Array ? text.data : Uint8Array.from(text.data);
  return new TextDecoder()
    .decode(bytes.subarray(0, text.size))
    .replace(/\0+$/, "");
}

export function nanos(stamp?: Stamp): number {
  return stamp?.nanosec ?? stamp?.nsec ?? 0;
}

// Pack only the populated prefix. The ROS renderer uses offsets in bytes.
export function fixedCloud(value: unknown): PointCloud2 {
  const cloud = value as Cloud;
  const count =
    Number.isSafeInteger(cloud.point_count) &&
    cloud.point_count >= 0 &&
    cloud.point_count <= cloud.points?.length
      ? cloud.point_count
      : 0;
  const organized =
    cloud.width > 0 && cloud.height > 0 && cloud.width * cloud.height === count;
  const width = organized ? cloud.width : count;
  const data = new Uint8Array(count * 24);
  const view = new DataView(data.buffer);
  for (let i = 0; i < count; ++i) {
    const p = cloud.points[i]!;
    const offset = i * 24;
    view.setFloat32(offset, p.x, true);
    view.setFloat32(offset + 4, p.y, true);
    view.setFloat32(offset + 8, p.z, true);
    view.setFloat32(offset + 12, p.intensity, true);
    view.setUint16(offset + 16, p.ring, true);
    view.setUint16(offset + 18, p.return_type, true);
    view.setFloat32(offset + 20, p.time, true);
  }
  const stamp = cloud.header?.stamp;
  return {
    header: {
      frame_id: fixedString(cloud.header?.frame_id),
      stamp: { sec: stamp?.sec ?? 0, nsec: nanos(stamp) },
    },
    width,
    height: organized ? cloud.height : 1,
    is_dense: cloud.is_dense,
    is_bigendian: false,
    point_step: 24,
    row_step: width * 24,
    data,
    fields: ["x", "y", "z", "intensity", "ring", "return_type", "time"].map(
      (name, i) => ({
        name,
        count: 1,
        offset: [0, 4, 8, 12, 16, 18, 20][i]!,
        datatype: i === 4 || i === 5 ? 4 : 7,
      }),
    ),
  };
}

export function fixedSummary(
  schema: string | undefined,
  value: unknown,
): string | undefined {
  if (!schema?.includes("fixedsized_msgs") || !value) {
    return undefined;
  }
  const name = schema.split(/[./]/).pop() ?? "";
  if (name.startsWith("FixedString")) {
    return fixedString(value);
  }
  if (name === "FixedTime" || name === "FixedHeader") {
    const header = value as FixedHeader;
    const stamp = name === "FixedTime" ? (value as Stamp) : header.stamp;
    return [
      fixedString(header.frame_id),
      `${stamp?.sec ?? 0} s + ${nanos(stamp)} ns`,
    ]
      .filter(Boolean)
      .join(" · ");
  }
  if (name === "FixedPointXYZIRT") {
    const p = value as Point;
    return `XYZ (${p.x}, ${p.y}, ${p.z}) · intensity ${p.intensity} · ring ${p.ring} · return ${p.return_type} · time ${p.time}`;
  }
  if (name.endsWith("PointCloud")) {
    const cloud = value as Cloud & { sensor_model: FixedString };
    return `${fixedString(cloud.sensor_model)} · ${cloud.point_count} / ${cloud.points.length}`;
  }
  if (name.startsWith("FixedImage")) {
    const frame = value as {
      encoding: FixedString;
      width: number;
      height: number;
    };
    return `${frame.width} × ${frame.height} · ${fixedString(frame.encoding)}`;
  }
  return undefined;
}
