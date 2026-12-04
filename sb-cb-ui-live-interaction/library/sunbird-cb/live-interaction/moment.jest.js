// Jest stand-in for 'moment', backed by dayjs (mapped in the workspace package.json jest config).
// Only @sunbird-cb/utils-v2 imports moment; this workspace does not install it. The calls utils-v2
// makes (format, isBetween, isAfter, isBefore, isSameOrAfter, startOf, fromNow, duration, utc)
// all exist in dayjs once these plugins are loaded. Not part of the published package.
const dayjs = require('dayjs')

dayjs.extend(require('dayjs/plugin/duration'))
dayjs.extend(require('dayjs/plugin/utc'))
dayjs.extend(require('dayjs/plugin/relativeTime'))
dayjs.extend(require('dayjs/plugin/isBetween'))
dayjs.extend(require('dayjs/plugin/isSameOrAfter'))
dayjs.extend(require('dayjs/plugin/isSameOrBefore'))

function moment(...args) {
  return dayjs(...args)
}
moment.duration = dayjs.duration
moment.utc = dayjs.utc
moment.default = moment

module.exports = moment
