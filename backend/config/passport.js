const passport = require('passport');
const LdapStrategy = require('passport-ldapauth');
const LocalStrategy = require('passport-local').Strategy;
const bcrypt = require('bcrypt');
const { getDb } = require('./db');

const configurePassport = () => {
    const db = getDb();
    const useLdap = process.env.LDAP_URL;

    // Local strategy is always configured for the admin user.
    passport.use(new LocalStrategy(
        async (username, password, done) => {
            try {
                const [rows] = await db.execute('SELECT * FROM users WHERE username = ?', [username]);
                if (rows.length === 0) {
                    return done(null, false, { message: 'Incorrect username.' });
                }
                const user = rows[0];

                if (!user.password) {
                    return done(null, false, { message: 'Password login not available for this user.' });
                }
                const match = await bcrypt.compare(password, user.password);
                if (!match) {
                    return done(null, false, { message: 'Incorrect password.' });
                }
                return done(null, user);
            } catch (err) {
                return done(err);
            }
        }
    ));

    if (useLdap) {
        console.log('LDAP configuration found. Initializing LDAP strategy.');
        passport.use('ldapauth', new LdapStrategy({
            server: {
                url: process.env.LDAP_URL,
                bindDN: process.env.LDAP_BIND_DN,
                bindCredentials: process.env.LDAP_BIND_PASSWORD,
                searchBase: process.env.LDAP_SEARCH_BASE,
                searchFilter: process.env.LDAP_SEARCH_FILTER
            }
        }));
    } else {
        console.log('No LDAP configuration. Using local strategy for all users.');
    }
    
    passport.serializeUser((user, done) => {
        const id = user.id ? `local:${user.id}` : `ldap:${user.dn}`;
        done(null, id);
    });

    passport.deserializeUser(async (id, done) => {
        const db = getDb();
        const [source, identifier] = id.split(/:(.*)/s);
        try {
            if (source === 'local') {
                const [rows] = await db.execute('SELECT id, username, name, department, is_admin, is_active, password FROM users WHERE id = ?', [identifier]);
                if (rows.length) {
                    const user = rows[0];
                    const userForSession = {
                        id: user.id,
                        username: user.username,
                        name: user.name,
                        department: user.department,
                        is_admin: !!user.is_admin,
                        is_active: !!user.is_active,
                        has_password: !!user.password
                    };
                    done(null, userForSession);
                } else {
                    done(null, null);
                }
            } else if (source === 'ldap') {
                done(null, { dn: identifier, username: 'LDAP User' }); // Simplified for now
            } else {
                done(new Error('Invalid session source'));
            }
        } catch (err) {
            done(err);
        }
    });
};

module.exports = configurePassport;