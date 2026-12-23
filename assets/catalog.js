function filterShares(shares, query = '', category = '') {
  const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return shares.filter(share => {
    const searchable = [share.title, share.date, share.type, share.category, share.description, ...(share.tags || [])].join(' ').toLocaleLowerCase();
    return (!category || share.category === category || share.type === category) && terms.every(term => searchable.includes(term));
  }).sort((a, b) => b.date.localeCompare(a.date));
}
if (typeof module !== 'undefined') module.exports = { filterShares };
