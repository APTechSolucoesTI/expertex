import type { jsPDF as JsPdf } from "jspdf";

const COLORS = {
  navy: [13, 43, 94] as const,
  teal: [0, 194, 203] as const,
  ink: [17, 24, 39] as const,
  muted: [102, 112, 133] as const,
  line: [221, 225, 231] as const,
  surface: [247, 248, 250] as const,
  white: [255, 255, 255] as const,
};

export type PdfOrientation = "portrait" | "landscape";
export type PdfCell = string | number | null | undefined;

export type PdfReportOptions = {
  title: string;
  subtitle?: string;
  reference?: string;
  orientation?: PdfOrientation;
  generatedAt?: Date;
};

type PdfAssets = {
  fontBase64?: string;
  logoDataUrl?: string;
};

type TableColumn = {
  label: string;
  width: number;
  align?: "left" | "right" | "center";
};

type InfoItem = { label: string; value: PdfCell };

let assetPromise: Promise<PdfAssets> | undefined;

function arrayBufferToBase64(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 32768) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 32768));
  }
  return btoa(binary);
}

async function loadPdfAssets(): Promise<PdfAssets> {
  if (typeof window === "undefined") return {};
  assetPromise ??= Promise.all([
    fetch("/fonts/Inter-Variable.ttf").then(async (response) => {
      if (!response.ok) throw new Error("Fonte Inter indisponível.");
      return arrayBufferToBase64(await response.arrayBuffer());
    }),
    fetch("/expertex-logo-transparent.png").then(async (response) => {
      if (!response.ok) throw new Error("Logo Expertex indisponível.");
      return `data:image/png;base64,${arrayBufferToBase64(await response.arrayBuffer())}`;
    }),
  ])
    .then(([fontBase64, logoDataUrl]) => ({ fontBase64, logoDataUrl }))
    .catch(() => ({}));
  return assetPromise;
}

export async function createExpertexPdf(options: PdfReportOptions) {
  const [{ jsPDF }, assets] = await Promise.all([
    import("jspdf"),
    loadPdfAssets(),
  ]);
  const doc = new jsPDF({
    orientation: options.orientation ?? "portrait",
    unit: "mm",
    format: "a4",
  });
  let fontFamily = "helvetica";
  if (assets.fontBase64) {
    try {
      doc.addFileToVFS("Inter-Variable.ttf", assets.fontBase64);
      doc.addFont("Inter-Variable.ttf", "Inter", "normal");
      doc.addFont("Inter-Variable.ttf", "Inter", "bold");
      fontFamily = "Inter";
    } catch {
      fontFamily = "helvetica";
    }
  }
  return new ExpertexPdf(doc, options, {
    fontFamily,
    logoDataUrl: assets.logoDataUrl,
  });
}

export class ExpertexPdf {
  readonly doc: JsPdf;
  readonly margin = 14;
  readonly contentTop = 65;
  readonly footerTop: number;
  y: number;
  private readonly options: PdfReportOptions;
  private readonly fontFamily: string;
  private readonly logoDataUrl?: string;

  constructor(
    doc: JsPdf,
    options: PdfReportOptions,
    assets: { fontFamily?: string; logoDataUrl?: string } = {},
  ) {
    this.doc = doc;
    this.options = options;
    this.fontFamily = assets.fontFamily ?? "helvetica";
    this.logoDataUrl = assets.logoDataUrl;
    this.footerTop = doc.internal.pageSize.getHeight() - 14;
    this.y = this.contentTop;
    this.drawPageFrame();
  }

  get pageWidth() {
    return this.doc.internal.pageSize.getWidth();
  }

  get contentWidth() {
    return this.pageWidth - this.margin * 2;
  }

  addPage() {
    this.doc.addPage();
    this.y = this.contentTop;
    this.drawPageFrame();
  }

  ensureSpace(height: number) {
    if (this.y + height > this.footerTop - 4) this.addPage();
  }

  section(title: string, subtitle?: string) {
    this.ensureSpace(subtitle ? 20 : 15);
    this.y += 3;
    this.doc.setTextColor(...COLORS.ink);
    this.doc.setFont(this.fontFamily, "bold");
    this.doc.setFontSize(11);
    this.doc.text(title, this.margin, this.y);
    this.y += 5.5;
    if (subtitle) {
      this.doc.setTextColor(...COLORS.muted);
      this.doc.setFont(this.fontFamily, "normal");
      this.doc.setFontSize(8);
      this.doc.text(subtitle, this.margin, this.y, {
        maxWidth: this.contentWidth,
      });
      this.y += 6;
    }
    this.doc.setDrawColor(...COLORS.teal);
    this.doc.setLineWidth(0.6);
    this.doc.line(this.margin, this.y, this.margin + 18, this.y);
    this.doc.setDrawColor(...COLORS.line);
    this.doc.setLineWidth(0.2);
    this.doc.line(
      this.margin + 18,
      this.y,
      this.pageWidth - this.margin,
      this.y,
    );
    this.y += 7;
  }

  infoGrid(items: InfoItem[], columns = 3) {
    if (!items.length) return;
    const gap = 3;
    const width = (this.contentWidth - gap * (columns - 1)) / columns;
    const rows = Math.ceil(items.length / columns);
    const rowHeight = 19;
    this.ensureSpace(rows * (rowHeight + gap));

    items.forEach((item, index) => {
      const column = index % columns;
      const row = Math.floor(index / columns);
      const x = this.margin + column * (width + gap);
      const y = this.y + row * (rowHeight + gap);
      this.doc.setFillColor(...COLORS.surface);
      this.doc.setDrawColor(...COLORS.line);
      this.doc.roundedRect(x, y, width, rowHeight, 1.2, 1.2, "FD");
      this.doc.setTextColor(...COLORS.muted);
      this.doc.setFont(this.fontFamily, "bold");
      this.doc.setFontSize(6.8);
      this.doc.text(item.label.toUpperCase(), x + 3.5, y + 6);
      this.doc.setTextColor(...COLORS.ink);
      this.doc.setFontSize(8.7);
      const value = String(item.value ?? "—");
      this.doc.text(value, x + 3.5, y + 13, { maxWidth: width - 7 });
    });
    this.y += rows * (rowHeight + gap) + 4;
  }

  table(columns: TableColumn[], rows: PdfCell[][]) {
    const tableWidth = columns.reduce((sum, column) => sum + column.width, 0);
    const scale = this.contentWidth / tableWidth;
    const widths = columns.map((column) => column.width * scale);
    const headerHeight = 9;

    const drawHeader = () => {
      this.ensureSpace(headerHeight + 6);
      this.doc.setFillColor(...COLORS.navy);
      this.doc.rect(this.margin, this.y, this.contentWidth, headerHeight, "F");
      this.doc.setTextColor(...COLORS.white);
      this.doc.setFont(this.fontFamily, "bold");
      this.doc.setFontSize(6.8);
      let x = this.margin;
      columns.forEach((column, index) => {
        const align = column.align ?? "left";
        const textX =
          align === "right"
            ? x + widths[index] - 2
            : align === "center"
              ? x + widths[index] / 2
              : x + 2;
        this.doc.text(column.label.toUpperCase(), textX, this.y + 6, {
          maxWidth: widths[index] - 4,
          align,
        });
        x += widths[index];
      });
      this.y += headerHeight;
    };

    drawHeader();
    if (!rows.length) {
      this.doc.setTextColor(...COLORS.muted);
      this.doc.setFont(this.fontFamily, "normal");
      this.doc.setFontSize(7.5);
      this.doc.text(
        "Nenhum registro para exibir.",
        this.margin + 2,
        this.y + 7,
      );
      this.y += 11;
      return;
    }

    rows.forEach((row, rowIndex) => {
      const lines = row.map(
        (cell, index) =>
          this.doc.splitTextToSize(
            String(cell ?? "—"),
            Math.max(4, widths[index] - 4),
          ) as string[],
      );
      const rowHeight = Math.max(
        10,
        5 + Math.max(...lines.map((line) => line.length)) * 3.5,
      );
      if (this.y + rowHeight > this.footerTop - 4) {
        this.addPage();
        drawHeader();
      }
      if (rowIndex % 2 === 1) {
        this.doc.setFillColor(...COLORS.surface);
        this.doc.rect(this.margin, this.y, this.contentWidth, rowHeight, "F");
      }
      this.doc.setTextColor(...COLORS.ink);
      this.doc.setFont(this.fontFamily, "normal");
      this.doc.setFontSize(7.2);
      let x = this.margin;
      lines.forEach((cellLines, index) => {
        const align = columns[index].align ?? "left";
        const textX =
          align === "right"
            ? x + widths[index] - 2
            : align === "center"
              ? x + widths[index] / 2
              : x + 2;
        this.doc.text(cellLines, textX, this.y + 6, {
          align,
          maxWidth: widths[index] - 4,
        });
        x += widths[index];
      });
      this.doc.setDrawColor(...COLORS.line);
      this.doc.line(
        this.margin,
        this.y + rowHeight,
        this.pageWidth - this.margin,
        this.y + rowHeight,
      );
      this.y += rowHeight;
    });
    this.y += 7;
  }

  note(title: string, value?: string | null) {
    if (!value?.trim()) return;
    const lines = this.doc.splitTextToSize(
      value,
      this.contentWidth - 8,
    ) as string[];
    const height = Math.max(18, 12 + lines.length * 3.8);
    this.ensureSpace(height + 4);
    this.doc.setFillColor(...COLORS.surface);
    this.doc.setDrawColor(...COLORS.line);
    this.doc.roundedRect(
      this.margin,
      this.y,
      this.contentWidth,
      height,
      1.5,
      1.5,
      "FD",
    );
    this.doc.setTextColor(...COLORS.ink);
    this.doc.setFont(this.fontFamily, "bold");
    this.doc.setFontSize(8);
    this.doc.text(title, this.margin + 4, this.y + 6);
    this.doc.setFont(this.fontFamily, "normal");
    this.doc.setTextColor(...COLORS.muted);
    this.doc.setFontSize(7.2);
    this.doc.text(lines, this.margin + 4, this.y + 11);
    this.y += height + 5;
  }

  save(filename: string) {
    const totalPages = this.doc.getNumberOfPages();
    for (let page = 1; page <= totalPages; page += 1) {
      this.doc.setPage(page);
      this.drawFooter(page, totalPages);
    }
    this.doc.save(filename);
  }

  private drawPageFrame() {
    const generatedAt = this.options.generatedAt ?? new Date();
    const headerBottom = 56;
    this.doc.setFillColor(...COLORS.white);
    this.doc.rect(0, 0, this.pageWidth, 30, "F");
    if (this.logoDataUrl) {
      // The official mark has a transparent background and sits directly on the page.
      this.doc.addImage(this.logoDataUrl, "PNG", this.margin, 2.5, 43, 24.4);
    } else {
      this.doc.setTextColor(...COLORS.ink);
      this.doc.setFont(this.fontFamily, "bold");
      this.doc.setFontSize(17);
      this.doc.text("EXPERTEX", this.margin, 17);
    }
    this.doc.setTextColor(...COLORS.muted);
    this.doc.setFont(this.fontFamily, "normal");
    this.doc.setFontSize(7);
    this.doc.text(
      "PCP  /  CONTROLE DE PRODUÇÃO",
      this.pageWidth - this.margin,
      17,
      {
        align: "right",
      },
    );
    this.doc.setFillColor(...COLORS.navy);
    this.doc.rect(0, 30, this.pageWidth, headerBottom - 30, "F");
    this.doc.setFillColor(...COLORS.teal);
    this.doc.rect(0, headerBottom, this.pageWidth, 1.2, "F");
    this.doc.setTextColor(174, 224, 231);
    this.doc.setFont(this.fontFamily, "bold");
    this.doc.setFontSize(6.5);
    this.doc.text("DOCUMENTO EXPERTEX", this.margin, 36.5);
    this.doc.setTextColor(...COLORS.white);
    this.doc.setFont(this.fontFamily, "bold");
    this.doc.setFontSize(12);
    this.doc.text(this.options.title, this.margin, 46);
    if (this.options.reference) {
      this.doc.setFontSize(17);
      this.doc.setTextColor(...COLORS.teal);
      this.doc.text(this.options.reference, this.pageWidth - this.margin, 46, {
        align: "right",
      });
    }
    if (this.options.subtitle) {
      this.doc.setTextColor(218, 230, 238);
      this.doc.setFont(this.fontFamily, "normal");
      this.doc.setFontSize(7.2);
      this.doc.text(this.options.subtitle, this.margin, 52, {
        maxWidth: this.contentWidth * 0.62,
      });
    }
    this.doc.setTextColor(190, 204, 222);
    this.doc.setFont(this.fontFamily, "normal");
    this.doc.setFontSize(6);
    this.doc.text(
      `Gerado em ${generatedAt.toLocaleString("pt-BR")}`,
      this.pageWidth - this.margin,
      53,
      { align: "right" },
    );
  }

  private drawFooter(page: number, totalPages: number) {
    const y = this.doc.internal.pageSize.getHeight() - 8;
    this.doc.setDrawColor(...COLORS.line);
    this.doc.line(this.margin, y - 3, this.pageWidth - this.margin, y - 3);
    this.doc.setTextColor(...COLORS.muted);
    this.doc.setFont(this.fontFamily, "normal");
    this.doc.setFontSize(5.8);
    this.doc.text(
      "Expertex · documento gerado pelo sistema de PCP",
      this.margin,
      y,
    );
    this.doc.text(
      `Página ${page} de ${totalPages}`,
      this.pageWidth - this.margin,
      y,
      {
        align: "right",
      },
    );
  }
}
