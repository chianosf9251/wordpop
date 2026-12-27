import { db, backup } from "../../data/db";

export function download(name: string, text: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([text], {
      type: name.endsWith("csv")
        ? "text/csv;charset=utf-8"
        : "application/json",
    }),
  );
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 3000);
}
export async function exportData() {
  const b = await backup();
  download("wordpop-" + b.exportedAt + ".json", JSON.stringify(b));
  await db.settings.update("prefs", { exportedAt: b.exportedAt });
}
