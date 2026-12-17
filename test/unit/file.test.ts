import { describe, expect, it } from "vitest"
import { getFileIcon, removeRandomSuffix } from "#shared/utils/file"

describe("getFileIcon", () => {
  it("picks an icon by MIME type", () => {
    expect(getFileIcon("image/png")).toBe("i-lucide-image")
    expect(getFileIcon("application/pdf")).toBe("i-lucide-file-text")
  })

  it("recognizes CSV by extension when the MIME type is generic", () => {
    expect(getFileIcon("application/octet-stream", "data.csv")).toBe("i-lucide-file-spreadsheet")
  })
})

describe("removeRandomSuffix", () => {
  it("strips the upload suffix and keeps the extension", () => {
    expect(removeRandomSuffix("report-a9857a7a.csv")).toBe("report.csv")
  })
})
