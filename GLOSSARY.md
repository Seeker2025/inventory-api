# Inventory

The inventory of one small shop's warehouse, and the people who work with it.

## Language

**Employee**:
A person who works in the warehouse and can log in under their own username. All Employees have the same rights.
_Avoid_: User, account, worker, staff member

**Deactivated Employee**:
An Employee who can no longer log in, usually because they have left. Their record and username are kept.
_Avoid_: Deleted, disabled, blocked

**Owner**:
The person who runs the shop and decides who becomes an Employee. To log in, the Owner must be an Employee too, with the same rights as any other.
_Avoid_: Admin, administrator, manager

**Session**:
The period, seven days at most, during which an Employee stays logged in on one device. It ends at logout or expiry, or earlier if the Employee's password is changed or they are deactivated. An Employee can have several Sessions at once.
_Avoid_: Login, token
