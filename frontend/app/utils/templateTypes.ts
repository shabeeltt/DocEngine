// core structured template types for docengine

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
}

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
