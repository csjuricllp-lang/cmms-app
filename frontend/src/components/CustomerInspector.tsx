import { useState } from 'react';
import type { ReactNode } from 'react';
import { X, UserSquare, Trash2, Edit2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import toast from 'react-hot-toast';
import { formatCurrency } from '../lib/currency';
import { CustomerModal } from './CustomerModal';
import { ConfirmationModal } from './ConfirmationModal';

interface CustomerInspectorProps {
    customer: any;
    onClose: () => void;
}

const NotSet = () => <span className="text-muted-foreground">Not set</span>;

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
    <div className="flex items-start gap-4 px-4 py-2.5">
        <dt className="w-32 shrink-0 text-[13px] text-muted-foreground">{label}</dt>
        <dd className="min-w-0 flex-1 text-[13px] font-medium text-foreground break-words">{children}</dd>
    </div>
);

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
    <section>
        <h3 className="mb-2 text-[13px] font-semibold text-foreground">{title}</h3>
        <dl className="rounded-lg border border-border divide-y divide-border bg-card">{children}</dl>
    </section>
);

export const CustomerInspector = ({ customer, onClose }: CustomerInspectorProps) => {
    const queryClient = useQueryClient();
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

    const deleteMutation = useMutation({
        mutationFn: async () => {
            return api.delete(`/customers/${customer.id}`);
        },
        onSuccess: () => {
            toast.success('Customer deleted');
            queryClient.invalidateQueries({ queryKey: ['customers'] });
            onClose();
        },
        onError: () => {
            toast.error('Failed to delete customer');
        }
    });

    const customFields: Array<{ name?: string; value?: string; unit?: string }> =
        (Array.isArray(customer.customFields) ? customer.customFields : []).filter((f: any) => f?.name && f?.value);
    const billingLines = [customer.billingAddress, customer.addressLine2, customer.addressLine3].filter(Boolean);

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/40 z-[1000] flex items-center justify-end"
            onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
        >
            <motion.div
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                className="w-full max-w-[480px] h-full bg-background shadow-2xl flex flex-col"
            >
                {/* Header */}
                <div className="h-14 px-4 border-b border-border bg-card flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-md bg-primary/10 flex items-center justify-center text-primary shrink-0">
                            <UserSquare className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                            <h2 className="text-[15px] font-semibold text-foreground truncate">{customer.name}</h2>
                            {customer.type && <p className="text-[12px] text-muted-foreground truncate">{customer.type}</p>}
                        </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                        <button
                            onClick={() => setIsEditModalOpen(true)}
                            className="p-2 rounded-md text-muted-foreground hover:bg-muted hover:text-primary transition-colors"
                            title="Edit customer"
                        >
                            <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                            onClick={() => setShowDeleteConfirm(true)}
                            disabled={deleteMutation.isPending}
                            className="p-2 rounded-md text-muted-foreground hover:bg-red-50 hover:text-red-600 transition-colors disabled:opacity-50"
                            title="Delete customer"
                        >
                            <Trash2 className="w-4 h-4" />
                        </button>
                        <button onClick={onClose} className="p-2 rounded-md text-muted-foreground hover:bg-muted transition-colors" title="Close">
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto p-4 space-y-5">
                    <Section title="Contact">
                        <Row label="Email">{customer.email ? <a href={`mailto:${customer.email}`} className="text-primary hover:underline">{customer.email}</a> : <NotSet />}</Row>
                        <Row label="Phone">{customer.phone ? <a href={`tel:${customer.phone}`} className="text-primary hover:underline">{customer.phone}</a> : <NotSet />}</Row>
                        <Row label="Website">
                            {customer.website ? (
                                <a href={/^https?:\/\//i.test(customer.website) ? customer.website : `https://${customer.website}`} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                                    {customer.website}
                                </a>
                            ) : <NotSet />}
                        </Row>
                        <Row label="Address">{customer.address || <NotSet />}</Row>
                    </Section>

                    <Section title="Billing">
                        <Row label="Hourly rate">{customer.hourlyRate ? `${formatCurrency(customer.hourlyRate)} / hour` : <NotSet />}</Row>
                        <Row label="Billing name">{customer.billingName || <span className="text-muted-foreground">Same as customer name</span>}</Row>
                        <Row label="Billing address">
                            {billingLines.length ? billingLines.map((line: string, i: number) => <div key={i}>{line}</div>) : <NotSet />}
                        </Row>
                    </Section>

                    {customer.description && (
                        <Section title="Notes">
                            <div className="px-4 py-2.5 text-[13px] text-foreground whitespace-pre-wrap">{customer.description}</div>
                        </Section>
                    )}

                    {customFields.length > 0 && (
                        <Section title="Custom fields">
                            {customFields.map((f, i) => (
                                <Row key={i} label={f.name!}>{f.value}{f.unit ? ` ${f.unit}` : ''}</Row>
                            ))}
                        </Section>
                    )}
                </div>

                {/* Footer */}
                <div className="h-10 px-4 border-t border-border bg-card flex items-center shrink-0">
                    <span className="text-[12px] text-muted-foreground">
                        Added {new Date(customer.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </span>
                </div>
            </motion.div>

            <AnimatePresence>
                {isEditModalOpen && (
                    <CustomerModal
                        customer={customer}
                        onClose={() => setIsEditModalOpen(false)}
                    />
                )}
            </AnimatePresence>

            <ConfirmationModal
                isOpen={showDeleteConfirm}
                onClose={() => setShowDeleteConfirm(false)}
                onConfirm={() => deleteMutation.mutate()}
                title="Delete customer"
                message={`Delete ${customer.name}? It will be removed from the customer list.`}
                confirmText="Delete customer"
                cancelText="Cancel"
                variant="danger"
                isLoading={deleteMutation.isPending}
            />
        </motion.div>
    );
};
