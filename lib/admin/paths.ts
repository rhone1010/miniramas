// lib/admin/paths.ts
//
// Where the Admin surfaces live. The login page sent a signed-in operator to
// /admin/store, a route deleted when the bundle-catalog admin was removed, so
// a correct password ended on a 404. One constant, one test that the target
// is a real route.

export const ADMIN_HOME  = '/admin'
export const ADMIN_LOGIN = '/admin/login'
