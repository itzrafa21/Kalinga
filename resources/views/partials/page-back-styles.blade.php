<style>
  .page-back {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.4rem;
    min-height: 40px;
    padding: 0.5rem 0.9rem;
    border-radius: 8px;
    border: 1px solid #d1d5db;
    background: #fff;
    color: #374151;
    font-family: inherit;
    font-size: 0.88rem;
    font-weight: 600;
    line-height: 1.2;
    text-decoration: none;
    white-space: nowrap;
    width: fit-content;
    margin: 0 0 1rem auto;
    cursor: pointer;
    box-shadow: none;
  }
  .page-back:hover {
    background: #f8fafc;
    color: #374151;
    text-decoration: none;
  }
  .page-back i {
    font-size: 0.95rem;
    line-height: 1;
  }
  .page-back-slot {
    display: flex;
    justify-content: flex-end;
    flex-shrink: 0;
    padding: 1rem 1.5rem 0;
    background: #effff4;
  }
  .org-detail-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    flex-wrap: wrap;
    padding: 0.85rem 1.5rem;
    border-bottom: 1px solid #eef2f0;
    background: #effff4;
    position: sticky;
    top: 0;
    z-index: 2;
    flex-shrink: 0;
  }
  .org-detail-toolbar .org-detail-tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 0.45rem;
    padding: 0;
    border: none;
    background: transparent;
    position: static;
    flex: 1;
    min-width: 0;
  }
  .org-detail-toolbar .page-back-slot {
    padding: 0;
    background: transparent;
    margin: 0 0 0 auto;
    align-items: center;
  }
  .org-detail-toolbar .page-back {
    margin: 0;
  }
</style>
