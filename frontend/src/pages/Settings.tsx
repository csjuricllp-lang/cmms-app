import { isModuleEnabled } from '../lib/modules';
import { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { 
    Settings2, Box, Package, Bell, Building2,
    UserCircle, Cpu, ClipboardList, ShoppingCart, Gauge, Tag, 
    Code2, Lock, Webhook, Clock, ShieldAlert, Globe, History, CreditCard
} from 'lucide-react';
import { cn } from '../lib/utils';
import { CompanyProfileWorkspace } from '../components/CompanyProfileWorkspace';
import { AssetSettingsWorkspace } from '../components/AssetSettingsWorkspace';
import { PartsSettingsWorkspace } from '../components/PartsSettingsWorkspace';
import { PurchaseOrderSettingsWorkspace } from '../components/PurchaseOrderSettingsWorkspace';
import { RolesWorkspace } from '../components/RolesWorkspace';
import { WorkOrderSettingsWorkspace } from '../components/WorkOrderSettingsWorkspace';
import { SLASettingsWorkspace } from '../components/SLASettingsWorkspace';
import { RequestsSettingsWorkspace } from '../components/RequestsSettingsWorkspace';
import { ApprovalChainsWorkspace } from '../components/ApprovalChainsWorkspace';
import { APISettingsWorkspace } from '../components/APISettingsWorkspace';
import { IntegrationsWorkspace } from '../components/IntegrationsWorkspace';
import { AuditLogSettingsWorkspace } from '../components/AuditLogSettingsWorkspace';
import { WebhooksWorkspace } from '../components/WebhooksWorkspace';
import { BillingWorkspace } from '../components/BillingWorkspace';
import { MeterSettingsWorkspace } from '../components/MeterSettingsWorkspace';
import { TagSettingsWorkspace } from '../components/TagSettingsWorkspace';
import { AuthSettingsWorkspace } from '../components/AuthSettingsWorkspace';
import { AutomationWorkspace } from '../components/AutomationWorkspace';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { useUserRole } from '../hooks/useUserRole';
import { MobileSettings } from './MobileSettings';

type SettingModule = 
    | 'general' | 'automation' | 'roles' | 'billing'
    | 'assets' | 'parts' | 'requests' | 'workorders' | 'purchaseorders' | 'meters' | 'tags'
    | 'api' | 'auth' | 'webhooks' | 'sla' | 'approvals' | 'integrations' | 'auditlog';

export const SettingsPage = () => {
    const { role } = useUserRole();
    const isOwnerOrAdmin = role === 'OWNER' || role === 'ADMIN' || role === 'ADMINISTRATOR' || role === 'MAINTENANCE MANAGER' || role === 'MANAGEMENT';
    const [searchParams, setSearchParams] = useSearchParams();
    const navigate = useNavigate();

    const validModules: SettingModule[] = [
        'general', 'automation', 'roles', 'billing',
        'assets', 'parts', 'requests', 'workorders', 'purchaseorders', 'meters', 'tags',
        'api', 'auth', 'webhooks', 'sla', 'approvals', 'integrations', 'auditlog'
    ];

    const tabParam = (searchParams.get('tab') || searchParams.get('module')) as SettingModule | null;
    const initialModule = tabParam && validModules.includes(tabParam) ? tabParam : 'parts';
    const [activeModule, setActiveModule] = useState<SettingModule>(initialModule);

    useEffect(() => {
        if (tabParam && validModules.includes(tabParam) && tabParam !== activeModule) {
            setActiveModule(tabParam);
        }
    }, [tabParam]);

    const sections = [
        {
            title: 'Organization',
            items: [
                { id: 'general', label: 'Company Profile', icon: Building2 },
                { id: 'billing', label: 'Billing & Subscription', icon: CreditCard },
                { id: 'automation', label: 'Automation', icon: Cpu },
                { id: 'roles', label: 'User Roles', icon: UserCircle },
                { id: 'sla', label: 'SLA Config', icon: Clock },
            ]
        },
        {
            title: 'Modules',
            items: [
                { id: 'assets', label: 'Assets', icon: Box },
                { id: 'parts', label: 'Parts & Inventory', icon: Package },
                { id: 'requests', label: 'Request Board', icon: Bell },
                { id: 'workorders', label: 'Work Orders', icon: ClipboardList },
                ...(isModuleEnabled('procurement') ? [{ id: 'purchaseorders', label: 'Purchase Orders', icon: ShoppingCart }] : []),
                { id: 'meters', label: 'Meters', icon: Gauge },
                { id: 'tags', label: 'Tags', icon: Tag },
            ]
        },
        {
            title: 'Advanced',
            items: [
                { id: 'api', label: 'API', icon: Code2 },
                { id: 'auth', label: 'Authentication', icon: Lock },
                { id: 'webhooks', label: 'Webhooks', icon: Webhook },
                { id: 'approvals', label: 'Approval Chains', icon: ShieldAlert },
                { id: 'integrations', label: 'Integrations', icon: Globe },
                ...(isOwnerOrAdmin ? [{ id: 'auditlog', label: 'Audit Log', icon: History }] : []),
            ]
        }
    ];

    const isMobile = useMediaQuery('(max-width: 768px)');

    if (isMobile) {
        return <MobileSettings />;
    }

    return (
        <div className="h-full flex bg-background">
            {/* Sidebar Cluster */}
            <div className="w-[230px] border-r border-[#E2E8F0] overflow-y-auto flex flex-col p-4 space-y-5 bg-card shrink-0 scrollbar-hide">
                <div className="px-3 py-1">
                    <h1 className="text-[18px] font-bold text-[#1E293B] tracking-tight">Organization</h1>
                </div>
                
                {sections.map((section) => (
                    <div key={section.title} className="space-y-1">
                        <h2 className="text-[11px] font-semibold text-[#94A3B8] px-3 py-1">{section.title}</h2>
                        <div className="space-y-0.5">
                            {section.items.map((item) => (
                                <button
                                    key={item.id}
                                    onClick={() => {
                                        setActiveModule(item.id as SettingModule);
                                        setSearchParams({ tab: item.id });
                                    }}
                                    className={cn(
                                        "w-full flex items-center gap-2.5 px-3 py-2 rounded-lg transition-all font-semibold text-[13px] group",
                                        activeModule === item.id 
                                            ? "bg-primary text-white shadow-sm shadow-primary/20" 
                                            : "text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#1E293B]"
                                    )}
                                >
                                    <item.icon className={cn("w-4 h-4 shrink-0 transition-colors", activeModule === item.id ? "text-white" : "text-[#94A3B8] group-hover:text-[#64748B]")} />
                                    <span className="truncate">{item.label}</span>
                                </button>
                            ))}
                        </div>
                    </div>
                ))}
            </div>

            {/* Content Context */}
            <div className="flex-1 flex flex-col bg-background overflow-hidden">
                {/* Minimal Header */}
                <div className="h-12 px-6 flex items-center justify-between gap-4 shrink-0 bg-card border-b border-[#E2E8F0]">
                    <h2 className="text-[16px] font-semibold text-primary tracking-tight truncate">
                        {sections.flatMap(s => s.items).find(i => i.id === activeModule)?.label || 'Settings'}
                    </h2>
                    <div className="flex items-center gap-2.5 shrink-0">
                        <button 
                            onClick={() => {
                                if (activeModule === 'requests') {
                                    navigate('/requests');
                                } else if (activeModule === 'workorders') {
                                    navigate('/work-orders');
                                } else if (activeModule === 'assets') {
                                    navigate('/assets');
                                } else if (activeModule === 'parts') {
                                    navigate('/inventory');
                                } else {
                                    navigate(-1);
                                }
                            }}
                            className="h-8 px-3 bg-card border border-[#E2E8F0] text-[#64748B] text-xs font-bold rounded-lg hover:bg-[#F1F5F9] transition-all whitespace-nowrap"
                        >
                            Back to Registry
                        </button>
                        {!['billing', 'roles', 'requests', 'general', 'meters', 'tags', 'auth', 'automation', 'webhooks', 'api', 'auditlog', 'sla'].includes(activeModule) && (
                            <button 
                                onClick={() => toast.success('Changes saved successfully!')}
                                className="h-8 px-4 bg-primary text-white text-xs font-bold rounded-lg shadow-sm shadow-primary/20 hover:bg-primary/90 transition-all whitespace-nowrap">
                                Save Changes
                            </button>
                        )}
                    </div>
                </div>

                {/* Workspace Container */}
                <div className="flex-1 overflow-y-auto px-6 py-5 custom-scrollbar scroll-smooth">
                    <div className="max-w-[1100px] mx-auto min-h-full">
                        {activeModule === 'general' && <CompanyProfileWorkspace />}
                        {activeModule === 'billing' && <BillingWorkspace />}
                        {activeModule === 'assets' && <AssetSettingsWorkspace />}
                        {activeModule === 'parts' && <PartsSettingsWorkspace />}
                        {activeModule === 'workorders' && <WorkOrderSettingsWorkspace />}
                        {activeModule === 'purchaseorders' && <PurchaseOrderSettingsWorkspace />}
                        {activeModule === 'roles' && <RolesWorkspace />}
                        {activeModule === 'sla' && <SLASettingsWorkspace />}
                        {activeModule === 'approvals' && <ApprovalChainsWorkspace />}
                        {activeModule === 'api' && <APISettingsWorkspace />}
                        {activeModule === 'integrations' && <IntegrationsWorkspace />}
                        {activeModule === 'auditlog' && <AuditLogSettingsWorkspace />}
                        {activeModule === 'requests' && <RequestsSettingsWorkspace onBack={() => navigate('/requests')} />}
                        {activeModule === 'webhooks' && <WebhooksWorkspace />}
                        {activeModule === 'meters' && <MeterSettingsWorkspace />}
                        {activeModule === 'tags' && <TagSettingsWorkspace />}
                        {activeModule === 'auth' && <AuthSettingsWorkspace />}
                        {activeModule === 'automation' && <AutomationWorkspace />}
                        
                        {!['general', 'billing', 'assets', 'parts', 'workorders', 'roles', 'requests', 'purchaseorders', 'sla', 'approvals', 'api', 'integrations', 'auditlog', 'webhooks', 'meters', 'tags', 'auth', 'automation'].includes(activeModule) && (
                            <div className="py-20 flex flex-col items-center justify-center text-center space-y-6">
                                <div className="w-16 h-16 rounded-2xl bg-transparent flex items-center justify-center border border-slate-100 animate-pulse">
                                    <Settings2 className="w-8 h-8 text-slate-200" />
                                </div>
                                <div className="space-y-2">
                                    <h3 className="text-lg font-bold text-slate-800">Module Under Construction</h3>
                                    <p className="text-slate-400 max-w-[360px] text-[14px]">CTO Antigravity is currently implementing this configuration segment.</p>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};
