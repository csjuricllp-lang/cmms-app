import { useState, useEffect, useMemo } from 'react';
import { X, Loader2, DollarSign, Shield, Building, MapPin, Tag, Wrench, AlertCircle } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useRoles } from '../hooks/useRoles';
import { useDepartments } from '../hooks/useData';
import { canBeAdmin, canBeExternal, CRITICALITY_CLASSES, designationOptions, findDesignation, groupRoles } from '../constants/roles';
import { useShifts } from '../hooks/useData';
import toast from 'react-hot-toast';
import { cn } from '../lib/utils';

interface EditUserModalProps {
    user: any;
    onClose: () => void;
}

export const EditUserModal = ({ user, onClose }: EditUserModalProps) => {
    const queryClient = useQueryClient();
    const { roles, isLoadingRoles: rolesLoading } = useRoles();
    const { shifts = [] } = useShifts();
    const { data: departments = [] } = useDepartments();

    // Identify current user to prevent self-demotion
    const userStr = localStorage.getItem('user');
    const currentUserId = userStr ? JSON.parse(userStr)?.id : null;
    const isEditingSelf = currentUserId === user.id;

    const [formData, setFormData] = useState({
        name: user.name || '',
        phone: user.phone || '',
        jobTitle: user.jobTitle || '',
        roleId: user.roleId || '',
        shiftId: user.shiftId || user.shift?.id || '',
        hourlyRate: user.hourlyRate !== undefined && user.hourlyRate !== null ? user.hourlyRate.toString() : '',
        companyRate: user.companyRate !== undefined && user.companyRate !== null ? user.companyRate.toString() : '',
        isExternal: Boolean(user.isExternal),
        isAdmin: Boolean(user.isAdmin),
        departmentId: user.departmentId || '',
        verifierClasses: (user.verifierClasses || []) as string[],
    });

    const { otherRoles } = groupRoles(roles);
    const designations = designationOptions(roles);
    const selectedRoleName = roles.find((r: any) => r.id === formData.roleId)?.name;
    const showExternal = canBeExternal(selectedRoleName);
    const showAdmin = canBeAdmin(selectedRoleName);
    const heldDesignation = findDesignation(selectedRoleName, formData.jobTitle, formData);
    const roleSelection = heldDesignation ? `d:${heldDesignation.key}` : formData.roleId ? `r:${formData.roleId}` : '';

    // A designation sets its role, flags and job title as in the role table; an older role sets only the role.
    const selectRole = (value: string) => {
        const designation = designations.find(d => `d:${d.key}` === value);
        if (designation) {
            setFormData(prev => ({
                ...prev,
                roleId: designation.roleId,
                jobTitle: designation.label,
                isAdmin: designation.isAdmin,
                isExternal: designation.isExternal,
            }));
        } else if (value.startsWith('r:')) {
            setFormData(prev => ({ ...prev, roleId: value.slice(2) }));
        }
    };

    const [selectedLocationIds, setSelectedLocationIds] = useState<string[]>(
        user.assignedLocationIds || user.locationRefs?.map((l: any) => l.id) || []
    );

    const [categories, setCategories] = useState<string[]>(user.categories || []);
    const [categoryInput, setCategoryInput] = useState('');

    const [skills, setSkills] = useState<string[]>(user.skills || []);
    const [skillInput, setSkillInput] = useState('');

    // Fetch tenant-scoped locations
    const { data: locationsData } = useQuery({
        queryKey: ['locations'],
        queryFn: () => api.get('/locations').then(res => res.data?.items || res.data || [])
    });
    const locations = useMemo(() => Array.isArray(locationsData) ? locationsData : [], [locationsData]);

    // Sync roleId if not initially present on user or after roles load
    useEffect(() => {
        if (roles.length > 0) {
            const currentSelected = roles.find((r: any) => r.id === formData.roleId);
            if (!currentSelected) {
                const targetRoleName = (user.roleName || user.role || user.accountType || '').trim().toLowerCase();
                const matched = roles.find((r: any) => 
                    r.id === user.roleId || 
                    (r.name && r.name.trim().toLowerCase() === targetRoleName)
                );
                if (matched) {
                    setFormData(prev => ({ ...prev, roleId: matched.id }));
                } else if (user.roleId) {
                    setFormData(prev => ({ ...prev, roleId: user.roleId }));
                }
            }
        }
    }, [roles, user?.id, user?.roleId, user?.roleName, user?.role, formData.roleId]);

    // Sync location selection if user data updates
    useEffect(() => {
        if (!user) return;
        const rawIds: string[] = user.assignedLocationIds && user.assignedLocationIds.length > 0
            ? user.assignedLocationIds
            : (user.locationRefs?.map((l: any) => l.id) || []);
        
        if (locations.length > 0) {
            const activeSet = new Set(locations.map((l: any) => l.id));
            setSelectedLocationIds(rawIds.filter((id: string) => activeSet.has(id)));
        } else {
            setSelectedLocationIds(rawIds);
        }
    }, [user?.id, locations]);

    // Sync categories and skills if user details load after modal opens
    useEffect(() => {
        if (user?.categories && Array.isArray(user.categories)) {
            setCategories(user.categories);
        }
        if (user?.skills && Array.isArray(user.skills)) {
            setSkills(user.skills);
        }
    }, [user?.id, user?.categories, user?.skills]);

    const hasDollarBadge = (roleName: string) => {
        const paidRoles = ['Owner', 'OWNER', 'Administrator', 'Maintenance Manager', 'Maintenance Leads', 'Limited Administrator', 'Limited Technician', 'Technician', 'Manager', 'Customer Department Manager'];
        return paidRoles.some(r => r.toLowerCase() === (roleName || '').toLowerCase());
    };

    const updateMutation = useMutation({
        mutationFn: async (data: typeof formData) => {
            // Auto-commit any pending inputs that the user typed without clicking "+ Add"
            const finalCategories = [...categories];
            if (categoryInput.trim() && !finalCategories.includes(categoryInput.trim())) {
                finalCategories.push(categoryInput.trim());
            }

            const finalSkills = [...skills];
            if (skillInput.trim() && !finalSkills.includes(skillInput.trim())) {
                finalSkills.push(skillInput.trim());
            }

            const payload: any = {
                name: data.name,
                phone: data.phone,
                jobTitle: data.jobTitle,
                shiftId: data.shiftId || null,
                departmentId: data.departmentId || null,
                hourlyRate: data.hourlyRate ? parseFloat(data.hourlyRate) : undefined,
                companyRate: data.companyRate ? parseFloat(data.companyRate) : undefined,
                categories: finalCategories,
                skills: finalSkills,
            };

            // Flags that the selected role cannot carry are cleared
            if (selectedRoleName) {
                payload.isExternal = showExternal && data.isExternal;
                payload.isAdmin = showAdmin && data.isAdmin;
                payload.verifierClasses = showExternal && !data.isExternal ? data.verifierClasses : [];
            }

            // Only send roleId if not editing self
            if (!isEditingSelf && data.roleId) {
                payload.roleId = data.roleId;
            }

            // 1. Update user profile & membership
            await api.patch(`/users/${user.id}`, payload);

            // 2. Update Location-Based Access Control (LBAC) - prune any stale or non-active IDs
            const activeSet = new Set(locations.map((l: any) => l.id));
            const safeLocationIds = locations.length > 0
                ? selectedLocationIds.filter(id => activeSet.has(id))
                : selectedLocationIds;

            await api.post(`/users/${user.id}/locations`, {
                locationIds: safeLocationIds
            });
        },
        onSuccess: () => {
            toast.success("User profile and permissions updated successfully");
            queryClient.invalidateQueries({ queryKey: ['users'] });
            queryClient.invalidateQueries({ queryKey: ['shifts'] });
            queryClient.invalidateQueries({ queryKey: ['user-detail', user.id] });
            onClose();
        },
        onError: (error: any) => {
            toast.error(error?.response?.data?.message || "Failed to update profile");
        }
    });

    const handleAddCategory = () => {
        const cleaned = categoryInput.trim().replace(/^,+|,+$/g, '');
        if (cleaned && !categories.includes(cleaned)) {
            setCategories([...categories, cleaned]);
            setCategoryInput('');
        }
    };

    const handleAddSkill = () => {
        const cleaned = skillInput.trim().replace(/^,+|,+$/g, '');
        if (cleaned && !skills.includes(cleaned)) {
            setSkills([...skills, cleaned]);
            setSkillInput('');
        }
    };

    const inputClasses = "w-full h-10 px-3 bg-card border border-border rounded-lg text-[14px] focus:outline-none focus:border-primary/80 transition-colors";
    const labelClasses = "text-[12px] font-bold text-foreground/80 uppercase tracking-wider block mb-1.5";

    return (
        <div 
            className="fixed inset-0 z-[1100] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4 font-outfit"
            onClick={(e) => {
                e.stopPropagation();
                onClose();
            }}
        >
            <div 
                className="bg-card rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 border border-slate-100 flex flex-col max-h-[90vh]"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-muted/30 shrink-0">
                    <div>
                        <h3 className="text-[17px] font-bold text-foreground">Edit Profile & Permissions</h3>
                        <p className="text-[12px] text-muted-foreground">{user.name} ({user.email})</p>
                    </div>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-600 transition-colors p-1.5 rounded-lg hover:bg-slate-100">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Form Body */}
                <div className="p-6 space-y-5 overflow-y-auto custom-scrollbar flex-1">
                    
                    {/* Basic Info */}
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className={labelClasses}>Full Name <span className="text-red-500">*</span></label>
                            <input
                                type="text"
                                className={inputClasses}
                                value={formData.name}
                                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                            />
                        </div>
                        <div>
                            <label className={labelClasses}>Phone Number</label>
                            <input
                                type="text"
                                className={inputClasses}
                                value={formData.phone}
                                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                                placeholder="+1 (555) 000-0000"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className={labelClasses}>Job Title</label>
                            <input
                                type="text"
                                className={inputClasses}
                                value={formData.jobTitle}
                                onChange={(e) => setFormData({ ...formData, jobTitle: e.target.value })}
                                placeholder="e.g. Lead Maintenance Technician"
                            />
                        </div>

                        {/* Role / Account Type Selection */}
                        <div>
                            <div className="flex items-center justify-between mb-1.5">
                                <label htmlFor="edit-user-role" className={labelClasses}>Designation</label>
                                {isEditingSelf && (
                                    <span className="text-[10px] text-amber-600 font-bold flex items-center gap-1">
                                        <AlertCircle className="w-3 h-3" /> Cannot change own role
                                    </span>
                                )}
                            </div>
                            <div className="relative">
                                <select
                                    id="edit-user-role"
                                    disabled={isEditingSelf || rolesLoading}
                                    className={cn(
                                        inputClasses,
                                        isEditingSelf && "opacity-60 bg-slate-100 cursor-not-allowed"
                                    )}
                                    value={roleSelection}
                                    onChange={(e) => selectRole(e.target.value)}
                                >
                                    {rolesLoading && <option value="">Loading roles...</option>}
                                    {!rolesLoading && roles.length === 0 && <option value="">No roles available</option>}
                                    {designations.length > 0 && (
                                        <optgroup label="Designations">
                                            {designations.map(d => (
                                                <option key={d.key} value={`d:${d.key}`}>{d.label}</option>
                                            ))}
                                        </optgroup>
                                    )}
                                    {otherRoles.length > 0 && (
                                        <optgroup label="Other roles">
                                            {otherRoles.map((r: any) => (
                                                <option key={r.id} value={`r:${r.id}`}>
                                                    {r.name} {hasDollarBadge(r.name) ? '($ Paid Seat)' : '(Free Seat)'}
                                                </option>
                                            ))}
                                        </optgroup>
                                    )}
                                </select>
                            </div>
                            {heldDesignation && (
                                <p className="mt-1 text-[11px] text-muted-foreground">
                                    Role: {heldDesignation.role}{heldDesignation.isAdmin ? ' + Admin' : heldDesignation.isExternal ? ' + External' : ''}. {heldDesignation.summary}
                                </p>
                            )}
                        </div>
                    </div>

                    {showExternal && (
                        <label className="flex items-start gap-3 p-3 border border-dashed border-border rounded-xl cursor-pointer">
                            <input
                                type="checkbox"
                                className="mt-0.5 w-4 h-4 rounded border-gray-300"
                                checked={formData.isExternal}
                                onChange={(e) => setFormData({ ...formData, isExternal: e.target.checked })}
                            />
                            <span>
                                <span className="block text-[13px] font-bold text-foreground">External contractor</span>
                                <span className="block text-[12px] text-muted-foreground">Sees only work orders assigned to them or their team.</span>
                            </span>
                        </label>
                    )}

                    {showExternal && !formData.isExternal && (
                        <fieldset className="p-3 border border-border rounded-xl">
                            <legend className="px-1 text-[13px] font-bold text-foreground">Verifier</legend>
                            <p className="text-[12px] text-muted-foreground mb-2">
                                May verify completed work by others on assets with these criticality levels. Leave empty for none.
                            </p>
                            <div className="flex flex-wrap gap-4">
                                {CRITICALITY_CLASSES.map(c => (
                                    <label key={c.value} className="flex items-center gap-2 text-[13px] cursor-pointer">
                                        <input
                                            type="checkbox"
                                            className="w-4 h-4 rounded border-gray-300"
                                            checked={formData.verifierClasses.includes(c.value)}
                                            onChange={(e) => setFormData({
                                                ...formData,
                                                verifierClasses: e.target.checked
                                                    ? [...formData.verifierClasses, c.value]
                                                    : formData.verifierClasses.filter(v => v !== c.value),
                                            })}
                                        />
                                        {c.label}
                                    </label>
                                ))}
                            </div>
                        </fieldset>
                    )}

                    {showAdmin && (
                        <label className="flex items-start gap-3 p-3 border border-border rounded-xl cursor-pointer">
                            <input
                                type="checkbox"
                                className="mt-0.5 w-4 h-4 rounded border-gray-300"
                                disabled={isEditingSelf}
                                checked={formData.isAdmin}
                                onChange={(e) => setFormData({ ...formData, isAdmin: e.target.checked })}
                            />
                            <span>
                                <span className="block text-[13px] font-bold text-foreground">Admin</span>
                                <span className="block text-[12px] text-muted-foreground">Can do system setup: settings, users, roles and data import.</span>
                            </span>
                        </label>
                    )}

                    <div>
                        <label htmlFor="edit-user-department" className={labelClasses}>Department</label>
                        <select
                            id="edit-user-department"
                            className={inputClasses}
                            value={formData.departmentId}
                            onChange={(e) => setFormData({ ...formData, departmentId: e.target.value })}
                        >
                            <option value="">No department</option>
                            {departments.map((d: any) => (
                                <option key={d.id} value={d.id}>{d.name}</option>
                            ))}
                        </select>
                        {selectedRoleName === 'Dept Leads' && (
                            <p className="mt-1 text-[11px] text-muted-foreground">
                                Dept Leads can accept or send back resolved requests from this department.
                            </p>
                        )}
                    </div>

                    {/* Work Shift */}
                    <div>
                        <div className="flex items-center justify-between mb-1.5">
                            <label className={labelClasses}>Work Shift / Schedule</label>
                        </div>
                        <div className="relative">
                            <select
                                className={inputClasses}
                                value={formData.shiftId}
                                onChange={(e) => setFormData({ ...formData, shiftId: e.target.value })}
                            >
                                <option value="">Flexible Availability (No Shift Constraint)</option>
                                {shifts.map((s: any) => (
                                    <option key={s.id} value={s.id}>
                                        {s.name} ({s.startTime} - {s.endTime})
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {/* Rates */}
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className={labelClasses}>Hourly Labor Cost</label>
                            <div className="relative">
                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-[14px] font-bold">₹</span>
                                <input
                                    type="number"
                                    step="0.01"
                                    className="w-full h-10 pl-7 pr-3 bg-card border border-border rounded-lg text-[14px] focus:outline-none focus:border-primary/80 transition-colors"
                                    value={formData.hourlyRate}
                                    onChange={(e) => setFormData({ ...formData, hourlyRate: e.target.value })}
                                    placeholder="0.00"
                                />
                            </div>
                        </div>
                        <div>
                            <label className={labelClasses}>Company Billing Rate</label>
                            <div className="relative">
                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-[14px] font-bold">₹</span>
                                <input
                                    type="number"
                                    step="0.01"
                                    className="w-full h-10 pl-7 pr-3 bg-card border border-border rounded-lg text-[14px] focus:outline-none focus:border-primary/80 transition-colors"
                                    value={formData.companyRate}
                                    onChange={(e) => setFormData({ ...formData, companyRate: e.target.value })}
                                    placeholder="0.00"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Facility / Location Permissions (LBAC) */}
                    <div>
                        <div className="flex items-center justify-between mb-1.5">
                            <label className={labelClasses}>Assigned Locations (LBAC)</label>
                            <span className="text-[11px] text-muted-foreground">
                                {selectedLocationIds.length === 0 ? 'All Facilities (Unrestricted)' : `${selectedLocationIds.length} facility assigned`}
                            </span>
                        </div>
                        <div className="p-3 border border-border rounded-xl bg-muted/20 max-h-36 overflow-y-auto custom-scrollbar space-y-1.5">
                            {locations.length === 0 ? (
                                <p className="text-[12px] text-gray-400 italic">No locations configured for this organization.</p>
                            ) : (
                                locations.map((loc: any) => {
                                    const isSelected = selectedLocationIds.includes(loc.id);
                                    return (
                                        <label 
                                            key={loc.id} 
                                            className="flex items-center gap-2.5 p-1.5 hover:bg-card rounded-lg cursor-pointer transition-colors text-[13px]"
                                        >
                                            <input
                                                type="checkbox"
                                                className="w-4 h-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer"
                                                checked={isSelected}
                                                onChange={(e) => {
                                                    if (e.target.checked) {
                                                        setSelectedLocationIds([...selectedLocationIds, loc.id]);
                                                    } else {
                                                        setSelectedLocationIds(selectedLocationIds.filter(id => id !== loc.id));
                                                    }
                                                }}
                                            />
                                            <MapPin className="w-3.5 h-3.5 text-primary shrink-0" />
                                            <span className="font-medium text-foreground">{loc.name}</span>
                                            {loc.address && <span className="text-gray-400 text-[11px]">({loc.address})</span>}
                                        </label>
                                    );
                                })
                            )}
                        </div>
                    </div>

                    {/* Categories */}
                    <div>
                        <label className={labelClasses}>Worker Categories</label>
                        <div className="flex gap-2 mb-2">
                            <input
                                type="text"
                                className="flex-1 h-9 px-3 bg-card border border-border rounded-lg text-[13px] focus:outline-none focus:border-primary/80"
                                placeholder="Add category (e.g. Electrical, HVAC)"
                                value={categoryInput}
                                onChange={(e) => setCategoryInput(e.target.value)}
                                onBlur={handleAddCategory}
                                onKeyDown={(e) => { 
                                    if (e.key === 'Enter' || e.key === ',') { 
                                        e.preventDefault(); 
                                        handleAddCategory(); 
                                    } 
                                }}
                            />
                            <button
                                type="button"
                                onClick={handleAddCategory}
                                className="px-3 h-9 bg-slate-100 hover:bg-slate-200 text-foreground text-[12px] font-bold rounded-lg transition-colors"
                            >
                                Add
                            </button>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                            {categories.map((cat, i) => (
                                <span key={i} className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-blue-50 text-primary border border-blue-100 text-[11px] font-bold rounded-lg">
                                    <Tag className="w-3 h-3" />
                                    {cat}
                                    <button
                                        type="button"
                                        onClick={() => setCategories(categories.filter((_, idx) => idx !== i))}
                                        className="hover:text-red-500"
                                    >
                                        &times;
                                    </button>
                                </span>
                            ))}
                        </div>
                    </div>

                    {/* Skills */}
                    <div>
                        <label className={labelClasses}>Skills & Certifications</label>
                        <div className="flex gap-2 mb-2">
                            <input
                                type="text"
                                className="flex-1 h-9 px-3 bg-card border border-border rounded-lg text-[13px] focus:outline-none focus:border-primary/80"
                                placeholder="Add skill (e.g. OSHA 30, Master Electrician)"
                                value={skillInput}
                                onChange={(e) => setSkillInput(e.target.value)}
                                onBlur={handleAddSkill}
                                onKeyDown={(e) => { 
                                    if (e.key === 'Enter' || e.key === ',') { 
                                        e.preventDefault(); 
                                        handleAddSkill(); 
                                    } 
                                }}
                            />
                            <button
                                type="button"
                                onClick={handleAddSkill}
                                className="px-3 h-9 bg-slate-100 hover:bg-slate-200 text-foreground text-[12px] font-bold rounded-lg transition-colors"
                            >
                                Add
                            </button>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                            {skills.map((skill, i) => (
                                <span key={i} className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-emerald-50 text-emerald-600 border border-emerald-100 text-[11px] font-bold rounded-lg">
                                    <Wrench className="w-3 h-3" />
                                    {skill}
                                    <button
                                        type="button"
                                        onClick={() => setSkills(skills.filter((_, idx) => idx !== i))}
                                        className="hover:text-red-500"
                                    >
                                        &times;
                                    </button>
                                </span>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div className="flex items-center justify-end gap-3 px-6 py-4 bg-muted/40 border-t border-gray-100 shrink-0">
                    <button 
                        onClick={onClose}
                        className="px-4 py-2 text-[14px] font-medium text-gray-600 hover:text-foreground transition-colors"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={() => updateMutation.mutate(formData)}
                        disabled={updateMutation.isPending || !formData.name}
                        className="px-5 py-2.5 bg-primary text-white rounded-xl text-[14px] font-bold hover:bg-primary/90 transition-all shadow-md shadow-primary/20 flex items-center gap-2 disabled:opacity-50"
                    >
                        {updateMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                        Save Changes
                    </button>
                </div>
            </div>
        </div>
    );
};
