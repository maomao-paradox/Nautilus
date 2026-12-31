import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { downloadAllImages, downloadSingleImage } = vi.hoisted(() => ({
  downloadAllImages: vi.fn().mockResolvedValue(undefined),
  downloadSingleImage: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@nightingale/document-api", () => ({
  downloadAllImages,
  downloadSingleImage,
}));

vi.mock("@nightingale/services/achievements", () => ({
  trackImageBatchDownload: vi.fn(),
}));

vi.mock("@nightingale/pages/sidepanel/utils/buildUrlRegex", () => ({
  buildUrlRegexGroups: (urls: string[]) => {
    const groups = new Map<string, string[]>();
    urls.forEach((url) => {
      const host = new URL(url).host;
      groups.set(host, [...(groups.get(host) ?? []), url]);
    });
    return [...groups].map(([host, samples]) => ({
      pattern: host,
      regex: /.*/,
      samples,
      ok: true,
      reliable: samples.length > 1,
    }));
  },
}));

import ImageDownload from "@nightingale/pages/sidepanel/views/ImageDownload";

describe("ImageDownload", () => {
  beforeEach(() => {
    downloadAllImages.mockClear();
    downloadSingleImage.mockClear();
  });

  it("opens a full-size image preview when a thumbnail is clicked", async () => {
    render(<ImageDownload />);

    const previewButton = await screen.findByRole("button", {
      name: "查看大图：image_1",
    });
    fireEvent.click(previewButton);

    await screen.findByRole("dialog");
    expect(
      document
        .querySelector(".image-preview-modal .full-image-preview")
        ?.getAttribute("src"),
    ).toContain("alicdn.com");
  });

  it("dims excluded URL groups and skips them in batch downloads", async () => {
    const { container } = render(<ImageDownload />);

    const groupLabel = await screen.findByText("img.alicdn.com");
    const groupCheckboxes = [
      ...container.querySelectorAll<HTMLInputElement>(
        ".regex-groups input[type=checkbox]",
      ),
    ];
    expect(groupCheckboxes.length).toBeGreaterThan(0);
    expect(groupCheckboxes.every((checkbox) => checkbox.checked)).toBe(true);

    const groupCheckbox = groupLabel.closest("label")?.querySelector("input");
    expect(groupCheckbox).not.toBeNull();
    if (!groupCheckbox) {
      throw new Error("URL regex group checkbox was not rendered");
    }
    expect(groupCheckbox.checked).toBe(true);

    fireEvent.click(groupCheckbox);

    const excludedImage = await waitFor(() =>
      container.querySelector<HTMLImageElement>(
        '.image-card img[src*="alicdn.com"]',
      ),
    );
    expect(
      excludedImage?.closest(".image-card")?.classList.contains("is-excluded"),
    ).toBe(true);
    const singleDownloadButton =
      excludedImage
        ?.closest(".image-card")
        ?.querySelector<HTMLButtonElement>(".download-single-btn");
    expect(singleDownloadButton?.disabled).toBe(true);

    fireEvent.click(
      screen.getByRole("button", {
        name: /下载 \(18\)/,
      }),
    );

    await waitFor(() => expect(downloadAllImages).toHaveBeenCalledOnce());
    const downloadedImages = downloadAllImages.mock.calls[0][0];
    expect(downloadedImages).toHaveLength(18);
    expect(downloadedImages.some((image) => image.src.includes("alicdn.com"))).toBe(
      false,
    );
  });
});
