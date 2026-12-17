import { AlertTriangle } from 'lucide-react';
import { useOfflineSync } from '../contexts/OfflineSyncContext';
import { discardOfflineIssue, retryOfflineIssue } from '../lib/offlineQueue';

/** Offline changes the server refused. They stay here until retried or discarded. */
export const OfflineIssues = () => {
    const { issues } = useOfflineSync();
    if (issues.length === 0) return null;

    return (
        <div
            role="alert"
            className="fixed bottom-20 md:bottom-6 left-4 right-4 md:left-auto md:w-96 z-[120] bg-card text-foreground border border-destructive/30 rounded-xl shadow-xl p-4"
        >
            <div className="flex items-center gap-2 text-sm font-semibold text-destructive">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                Offline changes not saved ({issues.length})
            </div>
            <ul className="mt-2 max-h-60 overflow-y-auto divide-y divide-border">
                {issues.map(issue => (
                    <li key={`${issue.kind}-${issue.id}`} className="py-2 text-sm">
                        <div className="font-medium break-words">{issue.label}</div>
                        <div className="text-muted-foreground break-words">{issue.error}</div>
                        <div className="mt-1 flex gap-4">
                            {issue.canRetry && (
                                <button type="button" className="text-primary font-medium" onClick={() => retryOfflineIssue(issue)}>
                                    Try again
                                </button>
                            )}
                            <button type="button" className="text-destructive font-medium" onClick={() => discardOfflineIssue(issue)}>
                                {issue.canRetry ? 'Discard' : 'Dismiss'}
                            </button>
                        </div>
                    </li>
                ))}
            </ul>
        </div>
    );
};
