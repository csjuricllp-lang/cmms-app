import React, { useRef } from 'react';
import { X, Printer, Copy, CheckCircle2, Clock, IndianRupee, Wrench, Package, Receipt } from 'lucide-react';
import toast from 'react-hot-toast';

export interface InvoiceData {
    invoiceNumber: string;
    status: 'PAID' | 'ISSUED' | 'DUE';
    issueDate: string | Date;
    dueDate: string | Date;
    currency: string;
    organization: {
        name: string;
    };
    workOrder: {
        id: string;
        workOrderNo: number;
        title: string;
        status: string;
        assetName: string;
        locationName: string;
    };
    lineItems: Array<{
        id: string;
        type: 'LABOR' | 'PART' | 'EXPENSE';
        description: string;
        quantity: number;
        unit: string;
        unitPrice: number;
        total: number;
    }>;
    totals: {
        subtotalLabor: number;
        subtotalParts: number;
        subtotalExpenses: number;
        subtotal: number;
        taxRate: number;
        taxAmount: number;
        grandTotal: number;
    };
}

interface InvoiceModalProps {
    isOpen: boolean;
    onClose: () => void;
    invoice: InvoiceData | null;
}

export const InvoiceModal: React.FC<InvoiceModalProps> = ({ isOpen, onClose, invoice }) => {
    const printRef = useRef<HTMLDivElement>(null);

    if (!isOpen || !invoice) return null;

    const handlePrint = () => {
        window.print();
    };

    const handleCopyNumber = () => {
        navigator.clipboard.writeText(invoice.invoiceNumber);
        toast.success(`Invoice #${invoice.invoiceNumber} copied to clipboard`);
    };

    const formatCurrency = (amt: number) => {
        return new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: invoice.currency || 'USD',
        }).format(amt);
    };

    return (
        <div className="fixed inset-0 z-[600] flex items-center justify-center p-4 md:p-6 animate-in fade-in duration-200">
            <div className="absolute inset-0 bg-background/30 backdrop-blur-sm" onClick={onClose} />
            <div className="relative w-full max-w-3xl max-h-[90vh] bg-card rounded-3xl shadow-2xl border border-border flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
                {/* Modal Bar */}
                <div className="px-6 py-4 border-b border-border flex items-center justify-between bg-muted/30">
                    <div className="flex items-center gap-2.5">
                        <div className="p-2 bg-primary/10 rounded-xl text-primary">
                            <Receipt className="w-5 h-5" />
                        </div>
                        <div>
                            <h3 className="text-[16px] font-black text-foreground tracking-tight">Invoice Generated</h3>
                            <p className="text-[12px] font-medium text-muted-foreground">WO #{invoice.workOrder.workOrderNo} — {invoice.invoiceNumber}</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            onClick={handleCopyNumber}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-card hover:bg-muted/50 text-[12px] font-bold text-foreground transition-all shadow-sm"
                            title="Copy Invoice Number"
                        >
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy #</span>
                        </button>
                        <button
                            onClick={handlePrint}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-[12px] font-bold transition-all shadow-sm"
                        >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Print Invoice</span>
                        </button>
                        <button
                            onClick={onClose}
                            className="p-2 hover:bg-muted/50 rounded-xl text-muted-foreground hover:text-foreground transition-all"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    </div>
                </div>

                {/* Printable Document Body */}
                <div ref={printRef} className="flex-1 overflow-y-auto p-6 md:p-8 space-y-6 bg-card print:p-0 print:overflow-visible">
                    {/* Invoice Header */}
                    <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b border-border">
                        <div>
                            <span className="text-[11px] font-black tracking-widest text-primary uppercase">Maintenance Service Invoice</span>
                            <h1 className="text-[28px] font-black text-foreground tracking-tight mt-0.5">{invoice.invoiceNumber}</h1>
                            <p className="text-[13px] font-bold text-muted-foreground mt-0.5">{invoice.organization.name}</p>
                        </div>
                        <div className="flex flex-col items-end gap-1.5">
                            <span className={`px-3 py-1 rounded-full text-[12px] font-black tracking-wider uppercase ${
                                invoice.status === 'PAID'
                                    ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20'
                                    : 'bg-amber-500/10 text-amber-600 border border-amber-500/20'
                            }`}>
                                {invoice.status}
                            </span>
                            <div className="text-[12px] font-medium text-muted-foreground text-right mt-1">
                                <div><span className="font-bold text-foreground">Issued:</span> {new Date(invoice.issueDate).toLocaleDateString()}</div>
                                <div><span className="font-bold text-foreground">Due:</span> {new Date(invoice.dueDate).toLocaleDateString()}</div>
                            </div>
                        </div>
                    </div>

                    {/* Work Order Info Card */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-4 rounded-2xl bg-muted/20 border border-border">
                        <div>
                            <span className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Work Order</span>
                            <p className="text-[13px] font-black text-foreground mt-0.5">#{invoice.workOrder.workOrderNo}</p>
                            <p className="text-[11px] font-medium text-muted-foreground truncate">{invoice.workOrder.title}</p>
                        </div>
                        <div>
                            <span className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Asset</span>
                            <p className="text-[13px] font-black text-foreground mt-0.5 truncate">{invoice.workOrder.assetName}</p>
                        </div>
                        <div>
                            <span className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Location</span>
                            <p className="text-[13px] font-black text-foreground mt-0.5 truncate">{invoice.workOrder.locationName}</p>
                        </div>
                        <div>
                            <span className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">WO Status</span>
                            <p className="text-[13px] font-black text-foreground mt-0.5">{invoice.workOrder.status}</p>
                        </div>
                    </div>

                    {/* Line Items Table */}
                    <div>
                        <h4 className="text-[13px] font-black uppercase tracking-wider text-muted-foreground mb-3">Itemized Services & Materials</h4>
                        <div className="rounded-2xl border border-border overflow-hidden">
                            <table className="w-full text-left border-collapse text-[13px]">
                                <thead>
                                    <tr className="bg-muted/40 border-b border-border text-[11px] font-black text-muted-foreground uppercase tracking-wider">
                                        <th className="py-3 px-4">Type</th>
                                        <th className="py-3 px-4">Description</th>
                                        <th className="py-3 px-4 text-right">Qty</th>
                                        <th className="py-3 px-4 text-right">Unit Price</th>
                                        <th className="py-3 px-4 text-right">Total</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border">
                                    {invoice.lineItems.length === 0 ? (
                                        <tr>
                                            <td colSpan={5} className="py-6 text-center text-muted-foreground font-medium italic">
                                                No billable labor, parts, or expenses logged for this work order.
                                            </td>
                                        </tr>
                                    ) : (
                                        invoice.lineItems.map((item, idx) => (
                                            <tr key={item.id || idx} className="hover:bg-muted/20 transition-colors">
                                                <td className="py-3 px-4">
                                                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider ${
                                                        item.type === 'LABOR' 
                                                            ? 'bg-blue-500/10 text-blue-600'
                                                            : item.type === 'PART'
                                                            ? 'bg-emerald-500/10 text-emerald-600'
                                                            : 'bg-purple-500/10 text-purple-600'
                                                    }`}>
                                                        {item.type === 'LABOR' && <Clock className="w-3 h-3" />}
                                                        {item.type === 'PART' && <Package className="w-3 h-3" />}
                                                        {item.type === 'EXPENSE' && <IndianRupee className="w-3 h-3" />}
                                                        {item.type}
                                                    </span>
                                                </td>
                                                <td className="py-3 px-4 font-semibold text-foreground">{item.description}</td>
                                                <td className="py-3 px-4 text-right font-medium text-muted-foreground">{item.quantity} {item.unit}</td>
                                                <td className="py-3 px-4 text-right font-medium text-muted-foreground">{formatCurrency(item.unitPrice)}</td>
                                                <td className="py-3 px-4 text-right font-black text-foreground">{formatCurrency(item.total)}</td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Financial Summary */}
                    <div className="flex flex-col md:flex-row justify-between items-start gap-4 pt-4 border-t border-border">
                        <div className="text-[12px] text-muted-foreground max-w-sm space-y-1">
                            <p className="font-bold text-foreground">Payment Terms: Net 30</p>
                            <p>All work was verified and logged via Enterprise Maintenance System.</p>
                        </div>
                        <div className="w-full md:w-72 space-y-2 p-4 rounded-2xl bg-muted/20 border border-border">
                            <div className="flex justify-between text-[12px] text-muted-foreground font-medium">
                                <span>Labor Subtotal:</span>
                                <span>{formatCurrency(invoice.totals.subtotalLabor)}</span>
                            </div>
                            <div className="flex justify-between text-[12px] text-muted-foreground font-medium">
                                <span>Parts Subtotal:</span>
                                <span>{formatCurrency(invoice.totals.subtotalParts)}</span>
                            </div>
                            <div className="flex justify-between text-[12px] text-muted-foreground font-medium">
                                <span>Expenses Subtotal:</span>
                                <span>{formatCurrency(invoice.totals.subtotalExpenses)}</span>
                            </div>
                            <div className="border-t border-border pt-2 flex justify-between text-[12px] font-bold text-foreground">
                                <span>Subtotal:</span>
                                <span>{formatCurrency(invoice.totals.subtotal)}</span>
                            </div>
                            <div className="flex justify-between text-[12px] text-muted-foreground">
                                <span>Tax (0%):</span>
                                <span>{formatCurrency(invoice.totals.taxAmount)}</span>
                            </div>
                            <div className="border-t-2 border-primary/30 pt-2 flex justify-between text-[16px] font-black text-primary">
                                <span>Grand Total:</span>
                                <span>{formatCurrency(invoice.totals.grandTotal)}</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};
