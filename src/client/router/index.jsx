"use client";

// Page navigation for the system, built on Next.js.
//
// The pages of this project were written against react-router, so this file
// offers the very same names with the very same behaviour — Link, NavLink,
// Navigate, useNavigate, useParams, useLocation, useSearchParams. Only the
// import line at the top of each page changes; every call inside the pages
// stays exactly as it was written.

import React, { useCallback, useEffect, useMemo, useRef } from "react";
import NextLink from "next/link";
import {
  useRouter,
  usePathname,
  useParams as useNextParams,
  useSearchParams as useNextSearchParams,
} from "next/navigation";

// ───────────────────────────────────────────────────────────────────────────
// Values carried from one page to the next.
//
// react-router could hand a value to the next page with
// navigate(to, { state }) and <Link state={...}>. Three places in this
// project use it: the message shown on the login page after registering, the
// job object handed to the clerk workspace, and the "from" page that keeps
// "My Work" highlighted. The value is kept against the address it was sent
// to, so it survives a page refresh and is never read by the wrong page.
// ───────────────────────────────────────────────────────────────────────────
const STATE_KEY = "__procurement_nav_state";

const pathOf = (to) => String(to || "").split("?")[0].split("#")[0] || "/";

const saveState = (to, state) => {
  if (typeof window === "undefined" || state === undefined) return;
  try {
    sessionStorage.setItem(STATE_KEY, JSON.stringify({ path: pathOf(to), state }));
  } catch {
    /* storage full or blocked - the page just loads without the extra value */
  }
};

const readState = (pathname) => {
  if (typeof window === "undefined") return undefined;
  try {
    const raw = sessionStorage.getItem(STATE_KEY);
    if (!raw) return undefined;
    const saved = JSON.parse(raw);
    return saved && saved.path === pathname ? saved.state : undefined;
  } catch {
    return undefined;
  }
};

// ───────────────────────────────────────────────────────────────────────────
// Telling apart "opened from inside the system" and "address typed in".
//
// react-router marked the first location of a page load with the key
// "default", and InAppOnly used that to stop people opening a record link
// directly. The counter below does the same job: it is zero on a fresh page
// load and goes up on every move made inside the system.
// ───────────────────────────────────────────────────────────────────────────
let navigationCount = 0;

export const markNavigation = () => {
  navigationCount += 1;
};

export const isDirectEntry = () => navigationCount === 0;

// ───────────────────────────────────────────────────────────────────────────

export const useNavigate = () => {
  const router = useRouter();

  return useMemo(() => {
    const navigate = (to, options = {}) => {
      // navigate(-1) means "go back", as it did before.
      if (typeof to === "number") {
        if (to < 0) router.back();
        else router.forward();
        return;
      }

      markNavigation();
      saveState(to, options.state);

      const target = String(to);
      if (options.replace) router.replace(target);
      else router.push(target);
    };
    return navigate;
  }, [router]);
};

export const useParams = () => {
  const params = useNextParams() || {};
  // Addresses hold one value per name, so give plain strings back exactly as
  // the pages expect them.
  const plain = {};
  for (const [key, value] of Object.entries(params)) {
    plain[key] = Array.isArray(value) ? value[0] : value;
  }
  return plain;
};

export const useLocation = () => {
  const pathname = usePathname() || "/";
  const searchParams = useNextSearchParams();
  const search = searchParams && searchParams.toString() ? `?${searchParams.toString()}` : "";

  return useMemo(
    () => ({
      pathname,
      search,
      hash: typeof window === "undefined" ? "" : window.location.hash,
      state: readState(pathname),
      key: isDirectEntry() ? "default" : `nav-${navigationCount}`,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pathname, search],
  );
};

export const useSearchParams = () => {
  const router = useRouter();
  const pathname = usePathname() || "/";
  const current = useNextSearchParams();
  const text = current ? current.toString() : "";

  // A changeable copy: pages in this project call .delete() on it before
  // handing it back to setSearchParams.
  const params = useMemo(() => new URLSearchParams(text), [text]);

  const setParams = useCallback(
    (next, options = {}) => {
      let query;
      if (next instanceof URLSearchParams) {
        query = next.toString();
      } else if (typeof next === "function") {
        query = String(next(new URLSearchParams(text)) || "");
      } else if (typeof next === "string") {
        query = next.replace(/^\?/, "");
      } else {
        const built = new URLSearchParams();
        for (const [key, value] of Object.entries(next || {})) {
          if (value !== undefined && value !== null) built.set(key, String(value));
        }
        query = built.toString();
      }

      const url = query ? `${pathname}?${query}` : pathname;
      markNavigation();
      if (options.replace) router.replace(url, { scroll: false });
      else router.push(url, { scroll: false });
    },
    [router, pathname, text],
  );

  return [params, setParams];
};

export const Navigate = ({ to, replace = false, state }) => {
  const router = useRouter();
  const sent = useRef(false);

  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    markNavigation();
    saveState(to, state);
    if (replace) router.replace(String(to));
    else router.push(String(to));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
};

export const Link = React.forwardRef(function Link(
  { to, href, replace, state, onClick, children, ...rest },
  ref,
) {
  const target = to !== undefined ? String(to) : String(href ?? "#");

  const handleClick = (event) => {
    markNavigation();
    saveState(target, state);
    if (onClick) onClick(event);
  };

  return (
    <NextLink ref={ref} href={target} replace={replace} onClick={handleClick} {...rest}>
      {children}
    </NextLink>
  );
});

export const NavLink = React.forwardRef(function NavLink(
  { to, href, end = false, replace, state, className, style, children, onClick, ...rest },
  ref,
) {
  const target = to !== undefined ? String(to) : String(href ?? "#");
  const pathname = usePathname() || "/";
  const linkPath = pathOf(target);

  const isActive = end
    ? pathname === linkPath || pathname === `${linkPath}/`
    : pathname === linkPath ||
      pathname.startsWith(linkPath.endsWith("/") ? linkPath : `${linkPath}/`);

  const renderProps = { isActive, isPending: false, isTransitioning: false };

  // A plain class name gets "active" added, which is what the stylesheets of
  // the supplier portal and the gate app expect. A function is called with
  // { isActive } instead, the same as before.
  const resolvedClassName =
    typeof className === "function"
      ? className(renderProps)
      : [className, isActive ? "active" : null].filter(Boolean).join(" ") || undefined;

  const resolvedStyle = typeof style === "function" ? style(renderProps) : style;

  const handleClick = (event) => {
    markNavigation();
    saveState(target, state);
    if (onClick) onClick(event);
  };

  return (
    <NextLink
      ref={ref}
      href={target}
      replace={replace}
      className={resolvedClassName}
      style={resolvedStyle}
      aria-current={isActive ? "page" : undefined}
      onClick={handleClick}
      {...rest}
    >
      {typeof children === "function" ? children(renderProps) : children}
    </NextLink>
  );
});

// Kept so that a page written with <Outlet /> still works: the surrounding
// Next.js layout passes the page in as children.
export const OutletContext = React.createContext(null);
export const Outlet = () => React.useContext(OutletContext);

export default {
  useNavigate,
  useParams,
  useLocation,
  useSearchParams,
  Navigate,
  Link,
  NavLink,
  Outlet,
};
