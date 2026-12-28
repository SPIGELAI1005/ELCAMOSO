import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("iOS programmatic scene retains the registered app-local bridge", () => {
  const scene = read("ios/App/App/SceneDelegate.swift");
  const plugin = read("ios/App/App/NativeJourneyCapturePlugin.swift");
  assert.match(scene, /rootViewController = NativeBridgeViewController\(\)/);
  assert.doesNotMatch(scene, /rootViewController = CAPBridgeViewController\(\)/);
  assert.match(plugin, /registerPluginInstance\(NativeJourneyCapturePlugin\(\)\)/);
});

test("native trace files request backup exclusion after writes", () => {
  const plugin = read("ios/App/App/NativeJourneyCapturePlugin.swift");
  for (const target of ["activeURL", "chunkURL", "traceURL"]) {
    assert.ok(plugin.includes("markExcludedFromBackup(" + target + ")"));
  }
  assert.match(plugin, /isExcludedFromBackup = true/);
});

test("Android excludes native and WebView app data from backup configurations", () => {
  const manifest = read("android/app/src/main/AndroidManifest.xml");
  assert.match(manifest, /android:allowBackup="false"/);
  assert.match(manifest, /android:fullBackupContent="@xml\/backup_rules"/);
  assert.match(manifest, /android:dataExtractionRules="@xml\/data_extraction_rules"/);
  const old = read("android/app/src/main/res/xml/backup_rules.xml");
  const modern = read("android/app/src/main/res/xml/data_extraction_rules.xml");
  for (const domain of [
    "root",
    "file",
    "database",
    "sharedpref",
    "external",
    "device_root",
    "device_file",
    "device_database",
    "device_sharedpref",
  ]) {
    const rule = '<exclude domain="' + domain + '" path="." />';
    assert.ok(old.includes(rule));
    assert.ok(modern.split("<device-transfer>")[0].includes(rule));
    assert.ok(modern.split("<device-transfer>")[1].includes(rule));
  }
});
