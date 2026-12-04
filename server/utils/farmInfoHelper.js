const FarmProfile = require('../models/FarmProfile');
const User = require('../models/User');

/**
 * Batch-resolve farm & farmer details for an array of farmer IDs.
 * Reuses FarmProfile first, falling back to User.farmName / User.farmAddress.
 */
const buildFarmMapForFarmers = async (farmerIds) => {
  const uniqueIds = [
    ...new Set(
      (farmerIds || [])
        .map((id) => (id && id._id ? String(id._id) : id ? String(id) : ''))
        .filter(Boolean)
    ),
  ];

  const map = new Map();
  if (uniqueIds.length === 0) return map;

  const [profiles, users] = await Promise.all([
    FarmProfile.find({ ownerUserId: { $in: uniqueIds } })
      .select(
        'ownerUserId farmName farmAddress farmDescription contactPhone contactEmail landArea landAreaUnit verificationStatus'
      )
      .lean(),
    User.find({ _id: { $in: uniqueIds } })
      .select('name email phone farmName farmAddress landArea landAreaUnit')
      .lean(),
  ]);

  const userById = new Map(users.map((u) => [String(u._id), u]));
  const profileByUserId = new Map(profiles.map((p) => [String(p.ownerUserId), p]));

  uniqueIds.forEach((fid) => {
    const u = userById.get(fid);
    const p = profileByUserId.get(fid);
    const farmerName = u?.name || 'Local Farmer';
    const farmName =
      (p?.farmName || u?.farmName || '').trim() || `${farmerName}'s Farm`;
    const farmAddress = (p?.farmAddress || u?.farmAddress || '').trim();
    map.set(fid, {
      farmerId: fid,
      farmerName,
      farmerEmail: u?.email || p?.contactEmail || '',
      farmerPhone: p?.contactPhone || u?.phone || '',
      farmName,
      farmAddress,
      farmDescription: p?.farmDescription || '',
      landArea: p?.landArea ?? u?.landArea ?? null,
      landAreaUnit: p?.landAreaUnit || u?.landAreaUnit || 'ACRE',
      verificationStatus: p?.verificationStatus || 'PENDING',
    });
  });

  return map;
};

module.exports = { buildFarmMapForFarmers };
