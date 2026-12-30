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

**Product**:
A kind of goods that the warehouse keeps. It has a name, an SKU and exactly one unit of measure, in which all its quantities are expressed.
_Avoid_: Item, article, good

**SKU**:
The code that Employees give a Product to identify it. No two Products share one, and case makes no difference.
_Avoid_: Article number, product code

**Movement**:
A record that a quantity of one Product entered or left the warehouse, and of the Employee who recorded it. It is either a Receipt or a Write-off and is never changed or deleted: a mistake is corrected by an opposite Movement.
_Avoid_: Transaction, operation, entry

**Receipt**:
A Movement that brings a quantity of a Product into the warehouse.
_Avoid_: Delivery, arrival, income

**Write-off**:
A Movement that takes a quantity of a Product out of the warehouse for any reason, including a sale. It can't exceed the Product's Stock.
_Avoid_: Issue, expense, withdrawal

**Stock**:
The quantity of a Product that is in the warehouse now: all its Receipts minus all its Write-offs. It is never negative.
_Avoid_: Balance, remainder, inventory

**Minimum Stock**:
The optional threshold set for a Product. While its Stock is below the threshold, the Product is marked for reorder; a Product without a threshold is never marked.
_Avoid_: Reorder level, safety stock, limit
