const fs = require('fs');
const path = 'c:\\cmms-juric\\cmms-app\\postman_collection.json';
const col = JSON.parse(fs.readFileSync(path, 'utf8'));

// 1. Update variables
const vars = {
  assetId: '0df46fd9-ab09-46ad-89d8-b967f1456ff7',
  workOrderId: '4a121523-a0b6-48c1-80bb-f1c9fad69e5b',
  checklistItemId: '194249d5-b9aa-42af-a170-66ddb3c9813e',
  partId: 'a50c69a6-5513-493a-9c36-ef841a51110a'
};

for (const v of col.variable) {
  if (vars[v.key]) {
    v.value = vars[v.key];
  }
}

// 2. Fix URLs
const traverse = (items) => {
  for (const item of items) {
    if (item.item) traverse(item.item);
    else if (item.request && item.request.url && item.request.url.path) {
      if (item.request.url.path.includes('settings') && item.request.url.path.includes('categories')) {
        item.request.url.path = ['categories'];
        item.request.url.raw = '{{baseUrl}}/categories';
      }
      if (item.request.url.path.includes('settings') && item.request.url.path.includes('shifts')) {
        item.request.url.path = ['shifts'];
        item.request.url.raw = '{{baseUrl}}/shifts';
      }
    }
  }
};
traverse(col.item);

fs.writeFileSync(path, JSON.stringify(col, null, 2));
console.log('Postman collection updated!');
