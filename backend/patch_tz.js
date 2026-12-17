const fs = require('fs');
const file = 'c:/cmms-juric/cmms-app/backend/src/preventive-maintenance/preventive-maintenance.service.ts';
let content = fs.readFileSync(file, 'utf8');

const targetStr = const localizedWithTime = this.applyTime(localizedBase, dueDateTimeStr);
    return this.dateService.toUTC(localizedWithTime, timezone);
  };

const replacementStr = const localizedWithTime = this.applyTime(localizedBase, dueDateTimeStr);
    const finalDate = this.dateService.toUTC(localizedWithTime, timezone);
    if (finalDate.getTime() < new Date().getTime()) {
      localizedWithTime.setDate(localizedWithTime.getDate() + 1);
      return this.dateService.toUTC(localizedWithTime, timezone);
    }
    return finalDate;
  };

content = content.replace(targetStr, replacementStr);
fs.writeFileSync(file, content);
