// core structured template types for docengine

import type { CanvasElement } from "./canvasTypes";

// variable values for a template: plain strings/numbers or arrays of rows for tables
export type TemplateData = Record<string, unknown>;

export type PageSize = "A4" | "Letter";
export type Orientation = "portrait" | "landscape";

export type SectionType =
  | "header"
  | "metadata_grid"
  | "items_table"
  | "code_verification"
  | "text_block"
  | "footer";

export interface HeaderConfig {
  companyName: string;
  documentTitle: string;
  tagline?: string;
  logoUrl?: string;
}

export interface MetadataField {
  label: string;
  value: string; // e.g. "{{invoice_number}}" or "Due: {{due_date}}"
}

export interface MetadataGridConfig {
  columns: 2 | 3 | 4;
  fields: MetadataField[];
}

export interface TableColumn {
  key: string;
  label: string;
  width?: string;
  align?: "left" | "center" | "right";
}

export interface ItemsTableConfig {
  dataKey: string; // e.g. "line_items"
  columns: TableColumn[];
  showTotals?: boolean;
  totalLabel?: string;
  totalValue?: string; // e.g. "{{total_amount}}"
}

export interface CodeVerificationConfig {
  codeType: "qr_code" | "barcode";
  value: string; // e.g. "{{verification_url}}" or "{{order_barcode}}"
  label?: string;
  caption?: string;
}

export interface TextBlockConfig {
  heading?: string;
  content: string; // e.g. "Payment instructions: {{payment_terms}}"
}

export interface FooterConfig {
  notes?: string;
  showPageNumbers?: boolean;
  terms?: string;
}

export type SectionConfig =
  | HeaderConfig
  | MetadataGridConfig
  | ItemsTableConfig
  | CodeVerificationConfig
  | TextBlockConfig
  | FooterConfig;

export interface TemplateSection {
  id: string;
  type: SectionType;
  title?: string;
  // variable name: the section only shows when this value is filled in
  showWhen?: string;
  config: SectionConfig;
}

export interface TemplateModel {
  id?: string;
  name: string;
  description?: string;
  pageSize: PageSize;
  orientation: Orientation;
  fontFamily?: "sans" | "serif" | "mono";
  primaryColor?: string;
  accentColor?: string;
  sections: TemplateSection[];
  sampleData: TemplateData;
  // "flow" (blocks stacked down the page) when missing, so older templates keep working.
  // "canvas" uses elements and background instead of sections.
  layout?: TemplateLayout;
  elements?: CanvasElement[];
  background?: string;
}

export type TemplateLayout = "flow" | "canvas";

// names shown in the editor for each section type
export const SECTION_LABELS: Record<SectionType, string> = {
  header: "Header",
  metadata_grid: "Info grid",
  items_table: "Item table",
  code_verification: "QR or barcode",
  text_block: "Notes",
  footer: "Footer",
};

// starting settings for a section added in the editor
export function createSectionConfig(type: SectionType): SectionConfig {
  switch (type) {
    case "header":
      return { companyName: "Acme Corp", documentTitle: "INVOICE", tagline: "Official Receipt" };
    case "metadata_grid":
      return {
        columns: 3,
        fields: [
          { label: "Document ID", value: "{{invoice_no}}" },
          { label: "Date", value: "{{issue_date}}" },
          { label: "Customer", value: "{{customer_name}}" },
        ],
      };
    case "items_table":
      return {
        dataKey: "items",
        columns: [
          { key: "description", label: "Description", width: "60%", align: "left" },
          { key: "quantity", label: "Qty", width: "20%", align: "center" },
          { key: "amount", label: "Amount", width: "20%", align: "right" },
        ],
        showTotals: true,
        totalLabel: "Grand Total",
        totalValue: "{{grand_total}}",
      };
    case "code_verification":
      return {
        codeType: "qr_code",
        value: "https://example.com/invoices/{{invoice_no}}",
        label: "Scan to view online",
        caption: "Links to the online copy of this document",
      };
    case "text_block":
      return { heading: "Terms & Conditions", content: "{{payment_notes}}" };
    case "footer":
      return { notes: "Thank you for your business.", terms: "", showPageNumbers: true };
  }
}

// default invoice template preset with dynamic variables and qr code
export const DEFAULT_INVOICE_TEMPLATE: TemplateModel = {
  name: "Invoice with QR Code",
  description: "Business invoice with line items and a QR code",
  pageSize: "A4",
  orientation: "portrait",
  primaryColor: "#2A3B5F",
  accentColor: "#D98F56",
  sections: [
    {
      id: "sec_header",
      type: "header",
      config: {
        companyName: "Acme Cloud Logistics",
        documentTitle: "INVOICE",
        tagline: "Tax Invoice & Delivery Receipt",
      } as HeaderConfig,
    },
    {
      id: "sec_meta",
      type: "metadata_grid",
      config: {
        columns: 3,
        fields: [
          { label: "Invoice Number", value: "{{invoice_no}}" },
          { label: "Invoice Date", value: "{{issue_date}}" },
          { label: "Customer Name", value: "{{customer_name}}" },
          { label: "Customer Email", value: "{{customer_email}}" },
          { label: "Payment Status", value: "{{payment_status}}" },
          { label: "Currency", value: "{{currency}}" },
        ],
      } as MetadataGridConfig,
    },
    {
      id: "sec_table",
      type: "items_table",
      config: {
        dataKey: "items",
        columns: [
          { key: "description", label: "Description", width: "50%", align: "left" },
          { key: "quantity", label: "Qty", width: "15%", align: "center" },
          { key: "unit_price", label: "Rate", width: "15%", align: "right" },
          { key: "amount", label: "Amount", width: "20%", align: "right" },
        ],
        showTotals: true,
        totalLabel: "Grand Total",
        totalValue: "{{grand_total}}",
      } as ItemsTableConfig,
    },
    {
      id: "sec_code",
      type: "code_verification",
      config: {
        codeType: "qr_code",
        value: "https://example.com/invoices/{{invoice_no}}",
        label: "Scan to view online",
        caption: "Links to the online copy of this invoice",
      } as CodeVerificationConfig,
    },
    {
      id: "sec_notes",
      type: "text_block",
      config: {
        heading: "Payment Terms & Bank Details",
        content: "{{payment_notes}}",
      } as TextBlockConfig,
    },
  ],
  sampleData: {
    invoice_no: "INV-2026-8812",
    issue_date: "2026-10-17",
    customer_name: "Apex Hyperware Ltd",
    customer_email: "billing@apexhyper.com",
    payment_status: "Paid",
    currency: "USD",
    grand_total: "$2,450.00",
    payment_notes: "Paid by bank transfer. Thank you for your business.",
    items: [
      { description: "Website redesign", quantity: 1, unit_price: "$1,800.00", amount: "$1,800.00" },
      { description: "Hosting (12 months)", quantity: 1, unit_price: "$650.00", amount: "$650.00" },
    ],
  },
};

// certificate preset, landscape, one per row of a student or staff list
export const CERTIFICATE_TEMPLATE: TemplateModel = {
  name: "Certificate",
  description: "Certificate of completion with a verification QR code",
  pageSize: "A4",
  orientation: "landscape",
  primaryColor: "#1E293B",
  accentColor: "#2563EB",
  sections: [
    {
      id: "sec_header",
      type: "header",
      config: { companyName: "{{organization}}", documentTitle: "CERTIFICATE", tagline: "of completion" },
    },
    {
      id: "sec_awarded",
      type: "text_block",
      config: {
        heading: "Awarded to {{recipient_name}}",
        content: "For completing {{course_name}} on {{completion_date}}.",
      },
    },
    {
      id: "sec_details",
      type: "metadata_grid",
      config: {
        columns: 2,
        fields: [
          { label: "Certificate no", value: "{{certificate_no}}" },
          { label: "Issued by", value: "{{issuer_name}}" },
        ],
      },
    },
    {
      id: "sec_verify",
      type: "code_verification",
      config: {
        codeType: "qr_code",
        value: "https://example.com/verify/{{certificate_no}}",
        label: "Verify this certificate",
        caption: "Scan to check it online",
      },
    },
  ],
  sampleData: {
    organization: "Acme Academy",
    recipient_name: "Jordan Lee",
    course_name: "Introduction to Data Analysis",
    completion_date: "2026-11-20",
    certificate_no: "CERT-0001",
    issuer_name: "Acme Academy",
  },
};

// packing slip preset with an item table and a tracking barcode
export const PACKING_SLIP_TEMPLATE: TemplateModel = {
  name: "Packing slip",
  description: "Order contents, shipping address and a tracking barcode",
  pageSize: "A4",
  orientation: "portrait",
  primaryColor: "#18181B",
  accentColor: "#059669",
  sections: [
    {
      id: "sec_header",
      type: "header",
      config: { companyName: "Acme Supplies", documentTitle: "PACKING SLIP", tagline: "Order {{order_no}}" },
    },
    {
      id: "sec_order",
      type: "metadata_grid",
      config: {
        columns: 3,
        fields: [
          { label: "Order no", value: "{{order_no}}" },
          { label: "Ship date", value: "{{ship_date}}" },
          { label: "Carrier", value: "{{carrier}}" },
          { label: "Ship to", value: "{{customer_name}}" },
          { label: "Address", value: "{{shipping_address}}" },
        ],
      },
    },
    {
      id: "sec_items",
      type: "items_table",
      config: {
        dataKey: "items",
        columns: [
          { key: "sku", label: "SKU", width: "25%", align: "left" },
          { key: "description", label: "Item", width: "55%", align: "left" },
          { key: "quantity", label: "Qty", width: "20%", align: "right" },
        ],
        showTotals: false,
      },
    },
    {
      id: "sec_tracking",
      type: "code_verification",
      config: {
        codeType: "barcode",
        value: "{{tracking_no}}",
        label: "Tracking number",
        caption: "Scan at the depot",
      },
    },
    {
      id: "sec_footer",
      type: "footer",
      config: { notes: "Thank you for your order.", terms: "", showPageNumbers: false },
    },
  ],
  sampleData: {
    order_no: "ORD-1042",
    ship_date: "2026-11-21",
    carrier: "DHL Express",
    customer_name: "Jordan Lee",
    shipping_address: "12 Market Street, Springfield",
    tracking_no: "TRK1042009",
    items: [
      { sku: "MUG-01", description: "Ceramic mug", quantity: 2 },
      { sku: "TEE-03", description: "Cotton t-shirt, medium", quantity: 1 },
    ],
  },
};
