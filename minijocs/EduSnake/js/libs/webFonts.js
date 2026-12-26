define([ 'settings' ], function( settings ){
    var webFonts = { areLoaded: false };

    function done() {
        webFonts.areLoaded = true;
    }

    // Sin Google Fonts (filtro del centro, sin conexión) el juego debe arrancar igual:
    // cargamos la fuente de iconos local y seguimos con la tipografía del sistema.
    function loadLocalOnly() {
        var link = document.createElement( 'link' );
        link.rel = 'stylesheet';
        link.href = 'css/fontawesome-v4.0.3.min.css';
        link.onerror = done;
        link.onload = function() {
            if ( !document.fonts || !document.fonts.load ) return done();
            document.fonts.load( '16px FontAwesome', '\uf11b' ).then( done, done );
        };
        document.head.appendChild( link );
    }

    require([ 'font!' +
        'google,' +
        'families: [' + settings.font.face + ',Fira+Mono::latin]|' +

        'custom,' +
        'families: [ FontAwesome ],' +
        'urls: [ css/fontawesome-v4.0.3.min.css ],' +
        'testStrings: { FontAwesome: \uf11b\uf013\uf028\uf0b2\uf059 }'

    ], done, loadLocalOnly );

    return webFonts
});
