import sharp from "sharp";
for (const [folder, size] of Object.entries({
  mdpi: 48,
  hdpi: 72,
  xhdpi: 96,
  xxhdpi: 144,
  xxxhdpi: 192,
  web: 192,
  pwa: 512,
})) {
  const path = ["web", "pwa"].includes(folder)
    ? "public/icon" + size + ".png"
    : "mobile/android/app/src/main/res/mipmap-" + folder + "/ic_launcher.png";
  await sharp("public/dripzy.png")
    .resize(size, size, { fit: "contain", background: "#211e19" })
    .flatten({ background: "#211e19" })
    .toFile(path);
}
