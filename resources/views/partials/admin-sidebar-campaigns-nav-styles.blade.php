.admin-nav-group { margin-bottom: 2px; }
.admin-nav-group__toggle {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 9px 11px;
  border-radius: 8px;
  font-size: 13px;
  color: #666;
  background: none;
  border: none;
  font-family: inherit;
  cursor: pointer;
  text-align: left;
}
.admin-nav-group__toggle:hover { background: #f4f5f7; color: #222; }
.admin-nav-group__toggle.is-active {
  background: #e8f8ee;
  color: #166534;
  font-weight: 600;
}
.admin-nav-group__toggle i.ti { font-size: 17px; }
.admin-nav-group__toggle .admin-nav-chevron {
  margin-left: auto;
  font-size: 12px;
  transition: transform 0.15s ease;
}
.admin-nav-group.is-open .admin-nav-chevron { transform: rotate(180deg); }
.admin-nav-group__menu {
  display: none;
  padding: 2px 0 6px 1.15rem;
}
.admin-nav-group.is-open .admin-nav-group__menu { display: block; }
.admin-nav-group__menu .admin-nav-subitem {
  font-size: 12.5px;
  padding: 7px 10px;
  gap: 8px;
}
.admin-nav-group__menu .admin-nav-subitem.active {
  color: #166534;
  font-weight: 650;
  background: #f0fdf4;
}
.admin-subtab-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  margin-left: auto;
  width: 1.15rem;
  height: 1.15rem;
  padding: 0;
  border-radius: 50%;
  background: #dc2626;
  color: #fff;
  font-size: 0.65rem;
  font-weight: 700;
  line-height: 1;
  flex-shrink: 0;
}
