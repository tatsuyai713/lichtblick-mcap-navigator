// SPDX-FileCopyrightText: Copyright (C) 2023-2026 Bayerische Motoren Werke Aktiengesellschaft (BMW AG)<lichtblick@bmwgroup.com>
// SPDX-License-Identifier: MPL-2.0

// This Source Code Form is subject to the terms of the Mozilla Public
// License, v2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/

import { fixedCloud, fixedString, fixedSummary } from "./fixedMessages";
import { decodeRawImage } from "./renderables/Images/decodeImage";
import { normalizeRosImage } from "./renderables/Images/imageNormalizers";
import { IMAGE_DATATYPES, POINTCLOUD_DATATYPES } from "./ros";

const fixed = (text: string) => ({
  size: text.length,
  data: Uint8Array.from([...text, "X"], (c) => c.charCodeAt(0)),
});
const header = { stamp: { sec: 42, nanosec: 999 }, frame_id: fixed("camera") };
const names = (types: Set<string>) =>
  [...types].filter((s) => s.startsWith("fixedsized_msgs/msg/"));

it("registers every fixed image and cloud", () => {
  expect(names(IMAGE_DATATYPES)).toHaveLength(21);
  expect(names(POINTCLOUD_DATATYPES)).toHaveLength(11);
});

it.each(names(IMAGE_DATATYPES))("renders %s", (schema) => {
  const encoding = schema.endsWith("Yuy2")
    ? "yuv422_yuy2"
    : schema.endsWith("Depth16")
      ? "16UC1"
      : schema.endsWith("Bgr8")
        ? "bgr8"
        : schema.endsWith("Rgb8")
          ? "rgb8"
          : "mono8";
  const step =
    encoding === "mono8"
      ? 2
      : encoding.endsWith("gr8") || encoding === "rgb8"
        ? 6
        : 4;
  const data = Uint8Array.from([81, 90, 81, 240, 0, 0].slice(0, step));
  const raw = {
    header,
    width: 2,
    height: 1,
    encoding: fixed(encoding),
    data,
    step,
  };
  const image = normalizeRosImage(
    raw as unknown as Parameters<typeof normalizeRosImage>[0],
  );
  expect(image.header.frame_id).toBe("camera");
  expect(image.header.stamp.nsec).toBe(999);
  expect(image.data).toBe(data);
  const rgba = new Uint8ClampedArray(8);
  decodeRawImage(image, {}, rgba);
  expect(rgba[3]).toBe(255);
  if (encoding === "yuv422_yuy2") {
    expect(rgba[0]).toBeGreaterThan(200);
    expect(rgba[2]).toBeLessThan(40);
  }
});

const point = {
  x: 3,
  y: 4,
  z: 5,
  intensity: 12,
  ring: 9,
  return_type: 2,
  time: 1.5,
};
it.each(names(POINTCLOUD_DATATYPES))(
  "packs only populated points of %s",
  (schema) => {
    const raw = {
      header,
      sensor_model: fixed("LiDAR"),
      width: 2,
      height: 1,
      points: [point, point],
      point_count: 1,
    };
    expect(fixedSummary(schema, raw)).toBe("LiDAR · 1 / 2");
    const cloud = fixedCloud(raw);
    expect(cloud.width).toBe(1);
    expect(cloud.data.length).toBe(24);
    expect(new DataView(cloud.data.buffer).getUint16(16, true)).toBe(9);
    expect(new DataView(cloud.data.buffer).getFloat32(20, true)).toBe(1.5);
    expect(fixedCloud({ ...raw, point_count: 3 }).data.length).toBe(0);
  },
);

it("shows the seven supporting types without padding", () => {
  for (const width of [16, 32, 64, 128]) {
    expect(
      fixedSummary(`fixedsized_msgs/msg/FixedString${width}`, fixed("abc")),
    ).toBe("abc");
  }
  expect(fixedString({ size: 9, data: [1] })).toBe("");
  expect(fixedSummary("fixedsized_msgs/msg/FixedTime", header.stamp)).toContain(
    "999 ns",
  );
  expect(fixedSummary("fixedsized_msgs/msg/FixedHeader", header)).toContain(
    "camera",
  );
  expect(fixedSummary("fixedsized_msgs/msg/FixedPointXYZIRT", point)).toContain(
    "XYZ (3, 4, 5)",
  );
});
