/* Runs inside the unchanged Groups engine scope in the isolated copy only. */
  showGroupsReview = function(){
    GROUPS_FILL_SLOT = null;
    showAspect();
  };
  document.getElementById('groupsCartBack').addEventListener('click', function(event){
    event.stopImmediatePropagation();
    hideAspect();
    showGroupsDiscovery();
  }, true);
