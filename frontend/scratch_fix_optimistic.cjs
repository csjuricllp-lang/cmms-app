const fs = require('fs');
const path = 'c:/cmms-juric/cmms-app/frontend/src/hooks/useWorkOrders.ts';
let content = fs.readFileSync(path, 'utf8');

content = content.replace(
  `        onMutate: async (variables) => {
            await queryClient.cancelQueries({ queryKey: ['work-orders'] });
            // Optimistically update the cache for instant UI feedback
            queryClient.setQueriesData({ queryKey: ['work-orders'] }, (oldData: any) => {`,
  `        onMutate: async (variables) => {
            await queryClient.cancelQueries({ queryKey: ['work-orders'] });
            const previousData = queryClient.getQueriesData({ queryKey: ['work-orders'] });
            // Optimistically update the cache for instant UI feedback
            queryClient.setQueriesData({ queryKey: ['work-orders'] }, (oldData: any) => {`
);

content = content.replace(
  `                if (oldData.id === variables.id) return { ...oldData, status: variables.status };
                return oldData;
            });
        },`,
  `                if (oldData.id === variables.id) return { ...oldData, status: variables.status };
                return oldData;
            });
            return { previousData };
        },`
);

content = content.replace(
  `        onError: (error: any) => {
            const message = error.response?.data?.message || 'Failed to update status';
            toast.error(message);
        }
    });`,
  `        onError: (error: any, variables: any, context: any) => {
            if (context?.previousData) {
                context.previousData.forEach(([queryKey, data]: any) => {
                    queryClient.setQueryData(queryKey, data);
                });
            }
            const message = error.response?.data?.message || 'Failed to update status';
            toast.error(message);
        }
    });`
);

fs.writeFileSync(path, content);
console.log("Done");
