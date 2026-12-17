const DB = require('../database');

const ROLE_SPLIT_SETTING_KEY = 'role_split_rep_to_inspector_v1';

/**
 * One-time idempotent migration: converts pre-existing 'representative' accounts
 * (formerly acting as department inspectors) to 'inspector', so Admin can then
 * explicitly assign 'representative' (ตัวแทนแผนกผู้ขอเบิกสติกเกอร์) as needed.
 */
async function ensureRoleSplitMigration() {
  try {
    if (!DB.AppSetting || !DB.User) return false;
    const existingFlag = await DB.AppSetting.findOne({ settingKey: ROLE_SPLIT_SETTING_KEY });
    if (existingFlag) return false;

    const users = await DB.User.find();
    for (const u of users) {
      if (u && u.role === 'representative') {
        await DB.User.findByIdAndUpdate(u._id || u.id, { role: 'inspector' });
      }
    }

    await DB.AppSetting.create({
      settingKey: ROLE_SPLIT_SETTING_KEY,
      settingValue: 'done',
      updatedBy: 'system'
    });
    return true;
  } catch (err) {
    console.warn('Role split migration notice:', err.message);
    return false;
  }
}

module.exports = {
  ROLE_SPLIT_SETTING_KEY,
  ensureRoleSplitMigration
};
