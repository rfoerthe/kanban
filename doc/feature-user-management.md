# User management

Administrators can create users, edit their names and roles, reset passwords and delete accounts. The last administrator cannot be demoted. A user cannot delete their own account. The same password rules apply to creation, reset and self-service. See [authentication](authentication.md).

Only public profile fields are returned. The user service detaches assigned tasks before deleting the account, records the previous assignee and increments the affected task versions. Session rows cascade on user deletion. Historical actor names remain even if the linked user is subsequently renamed or deleted.
